# Snowy night (15 s, no music)

Original 3D scene; the only sound is generated wind. Needs `pip install bpy opencv-python-headless OpenEXR` and ffmpeg.

    python scene.py 5040 28 /abs/path/final.exr   # panorama, plus final_z.exr for depth
    python post.py final.exr snowy-night.mp4      # camera pan, snowfall, sound
