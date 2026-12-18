"""Build the internal-only control from locally pinned BERT-Tiny checkpoints."""
import argparse
import pathlib

from safetensors.torch import load_file, save_file
from weight_overlay import TARGET


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('parent', 'winner', 'output'):
        parser.add_argument(name, type=pathlib.Path)
    a = parser.parse_args()
    if a.output.exists():
        parser.error('Refusing to overwrite an existing path')
    parent, winner = (load_file(str(p)) for p in (a.parent, a.winner))
    if parent.keys() != winner.keys() or TARGET not in parent:
        parser.error('Expected matching direct-loop checkpoints')
    parent[TARGET] = winner[TARGET]
    save_file(parent, str(a.output))


if __name__ == '__main__':
    main()
