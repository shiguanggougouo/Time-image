# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: a reusable random seed with generation control.

The seed value is an INT widget with ComfyUI's native ``control_after_generate``
support, so the familiar fixed / increment / decrement / randomize dropdown
(the "generation control" in the screenshot) works out of the box in both the
classic canvas and Nodes 2.0. The "Manual Random Seed" button is added by the
browser extension in web/random_seed.js.
"""

MAX_SEED = 1125899906842624  # same range used by ComfyUI's sample seeds


class TimeRandomSeed:
    """Output a single reusable seed integer."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "seed": (
                    "INT",
                    {
                        # Default to a fixed seed of 1. Passing the string
                        # "fixed" (instead of boolean True) makes BOTH the
                        # classic canvas and Nodes 2.0 initialise the
                        # generation-control dropdown to "fixed"; boolean True
                        # is interpreted as "randomize" by the frontend.
                        "default": 1,
                        "min": 0,
                        "max": MAX_SEED,
                        "control_after_generate": "fixed",
                    },
                ),
            }
        }

    RETURN_TYPES = ("INT",)
    RETURN_NAMES = ("seed",)
    FUNCTION = "get_seed"
    CATEGORY = "Time image/工具"
    DESCRIPTION = "Reusable random seed. Use the generation-control dropdown for fixed/increment/decrement/randomize, or the button to roll a new seed."
    SEARCH_ALIASES = [
        "time 随机种", "随机种", "随机种子", "种子", "seed", "random seed", "seed number",
    ]

    def get_seed(self, seed=1):
        return (int(seed),)
