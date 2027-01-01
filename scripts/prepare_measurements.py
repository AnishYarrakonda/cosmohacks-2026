"""Cut the public DiffRIR classroom recordings down to what the check needs.

Source: Wang et al., "Hearing Anything Anywhere" (CVPR 2024), CC BY 4.0,
https://zenodo.org/records/11195833 (classroomBase.zip).

Usage: python prepare_measurements.py bin_RIRs.npy bin_xyzs.npy OUT_DIR
Writes rirs.f32 (one second per position at 48 kHz) and xyz.json.
"""
import json
import sys

import numpy as np

KEEP = 48000
rirs = np.load(sys.argv[1], mmap_mode="r")
xyz = np.load(sys.argv[2])
rirs = rirs[:, 0]  # left ear of the two-ear recordings
np.asarray(rirs[:, :KEEP], dtype="<f4").tofile(f"{sys.argv[3]}/rirs.f32")
json.dump(xyz.round(4).tolist(), open(f"{sys.argv[3]}/xyz.json", "w"))
print(len(xyz), "positions")
