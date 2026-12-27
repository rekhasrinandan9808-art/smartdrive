"""Train the pothole model. Run on Google Colab (free GPU): python train.py path/to/data.yaml"""
import shutil, sys
from ultralytics import YOLO

best = YOLO("yolo11n.pt").train(data=sys.argv[1], epochs=50, imgsz=640).save_dir / "weights" / "best.pt"
shutil.copy(best, "pothole.pt")
print("Done. Copy pothole.pt into api/models/")
