# The places inside the body

Pictures for `public/body`: ten places (blood vessel, heart, lungs, brain, gut, bone, kidney, eye, skin, defence cells) and the
capsule NEXUS travels in (`dome`, `panel`, `panel-m`). Original work, modelled in Python and rendered with Blender
(`pip install bpy numpy pillow`; helpers from `tools/scientist`). They are drawn to explain, not to scale. From the repository root:

    python3 tools/body/body.py [--quick] [heart lungs ...]
    python3 tools/body/convert.py tools/body/out public/body
