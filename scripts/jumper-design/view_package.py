"""Open a .map (with its default robot) in MuJoCo's native viewer, to look at it locally.

No controller runs: Jumper only stands in its preview pose and then falls under gravity.
usage: python view_package.py JUMPER_DESIGN MAP
"""
import sys
from pathlib import Path

root, package = map(Path, sys.argv[1:3])
sys.path.insert(0, str(root / 'src'))
import mujoco.viewer
from shellflow.map_package import compose_default
from shellflow.package_io import read_archive

model, data, report = compose_default(read_archive(package), profile=root / 'robots/jumper/profile.json')
print('composed:', report.get('passed'))
model.vis.map.znear = 0.002  # large maps otherwise clip close to Jumper
mujoco.viewer.launch(model, data)
