# The rooms of the specialist modes

Pictures for `public/rooms`: a classroom (Educational), a clinic (Medical), a law library (Legal) and a server den (IT), each
by day and by night, with a desk for the front. Original work, modelled in Python and rendered with Blender
(`pip install bpy numpy pillow`; the helpers and the camera are those of `tools/scientist/lab.py`). From the repository root:

    python3 tools/rooms/rooms.py [--quick] [education_day education_night education_desk education_desk_m ...]
    python3 tools/rooms/convert.py tools/rooms/out public/rooms

The writing in the classroom is Kalam by Indian Type Foundry (SIL Open Font License, `public/scientist/kalam-OFL.txt`).
