import json
import sys

import wire


def main():
    for line in sys.stdin:
        if line.strip():
            sys.stdout.write(json.dumps(wire.handle_text(line), separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
