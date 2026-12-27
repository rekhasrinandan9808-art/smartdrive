// SmartDrive AI bench prototype: LEDs or a relay board only. Do NOT wire this to a real car.
// Arduino IDE with the "esp32" boards package. Not yet compiled or tested on a board.
#include <WiFi.h>
#include <WebServer.h>
#include "mbedtls/md.h"

const char* WIFI_NAME = "YOUR_HOTSPOT";
const char* WIFI_PASS = "YOUR_PASSWORD";
const char* SHARED_KEY = "change-this-to-a-long-secret";   // same as in the app
const int PINS[] = {25, 26, 27};                            // window, lock, AC

WebServer server(80);
String nonce = "";

String sign(const String& text) {
  uint8_t out[32];
  mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),
                  (const uint8_t*)SHARED_KEY, strlen(SHARED_KEY),
                  (const uint8_t*)text.c_str(), text.length(), out);
  char hex[65];
  for (int i = 0; i < 32; i++) sprintf(hex + i * 2, "%02x", out[i]);
  return String(hex);
}

void setup() {
  Serial.begin(115200);
  for (int p : PINS) { pinMode(p, OUTPUT); digitalWrite(p, LOW); }
  WiFi.begin(WIFI_NAME, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  Serial.println(WiFi.localIP());                           // type this into the app

  server.on("/ping", []() { server.send(200, "text/plain", "SmartDrive ESP32 ready"); });
  server.on("/nonce", []() {
    nonce = String(esp_random(), HEX) + String(esp_random(), HEX);
    server.send(200, "text/plain", nonce);
  });
  server.on("/set", HTTP_POST, []() {
    int pin = server.arg("pin").toInt(), on = server.arg("on").toInt();
    bool known = false;
    for (int p : PINS) known |= (p == pin);
    bool good = nonce.length() && server.arg("sig") == sign(nonce + "|" + pin + "|" + on);
    nonce = "";                                             // each value works once
    if (!known || !good) { server.send(403, "text/plain", "refused"); return; }
    digitalWrite(pin, on ? HIGH : LOW);
    server.send(200, "text/plain", "ok");
  });
  server.begin();
}

void loop() { server.handleClient(); }
