# The rooms of scientist mode

Pictures for `public/scientist`: the lab, the spaceship and the fifteen places a deep dive can go to. Original work,
modelled in Python and rendered with Blender (`pip install bpy numpy opencv-python pillow`). Run from the repository root:

    python3 tools/scientist/lab.py [lab_day lab_night table table_m hull console_w console_m seat]
    python3 tools/scientist/dest.py [names]
    python3 tools/scientist/ship.py                                 # his ship from outside, for the flight
    gcc -O3 -ffast-math tools/scientist/space.c -o /tmp/space -lm   # black hole (light bent by gravity), star, galaxy
    for n in blackhole sun galaxy; do /tmp/space $n tools/scientist/out/$n.raw; done
    python3 tools/scientist/space.py                                # also the Earth, from NASA's Blue Marble (public domain)
    python3 tools/scientist/grade.py <rendered> <graded> [names]    # light, sky, and the subject on the left
    python3 tools/scientist/convert.py <graded> public/scientist

`earth-blue-marble.jpg` is not kept here: any equirectangular Blue Marble picture will do. The board's handwriting is
Kalam by Indian Type Foundry (SIL Open Font License, `public/scientist/kalam-OFL.txt`).
