# The places of the law

Pictures for `public/law`: eight places (archive, courtroom, hall of contracts, house of the first law, street of homes, market,
family tree, museum of ideas) and the bench in front of NEXUS (`desk`, `desk-m`). Original work, modelled in Python and rendered
with Blender (`pip install bpy numpy pillow`; helpers from `tools/scientist`). No real court, emblem or document. From the root:

    python3 tools/law/law.py [--quick] [archive court ...]
    python3 tools/law/convert.py tools/law/out public/law
