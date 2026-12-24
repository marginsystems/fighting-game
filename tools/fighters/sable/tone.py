"""Her skin in numbers, the same for head and body, so that no seam shows: colour from melanin and blood, and what every patch of skin has everywhere."""
import numpy as np
from common import *


def skin(melanin, blood, yellow=0.):
    """linear colour of skin. .5, .5 is her normal tone; more melanin is browner, more blood is redder"""
    m, b, y = (np.asarray(x, F32)[..., None] if np.ndim(x) else x for x in (melanin, blood, yellow))
    return np.array([.720, .712, .590], F32) * np.exp(-m * np.array([.55, 1.0, 1.55], F32) - b * np.array([.12, .85, .70], F32) - y * np.array([0, .05, .35], F32))


def field(P):
    """P: (..., 3) places at rest in the pack's space. dict: melanin, blood, yellow, rough, and h, the height of net lines and pores in metres"""
    big, mid, small = noise(P, .085, 31, 3), noise(P, .016, 32, 3), noise(P, .0035, 33, 2); red = noise(P, .05, 34, 3)
    fr = cells(P, .0072, 41); spot = np.exp(-(fr[..., 0] / (.10 + .13 * fr[..., 2])) ** 2) * (fr[..., 2] > .52) * smooth(-.1, .5, noise(P, .05, 42) + .15)
    mo = cells(P, .046, 43); mole = np.exp(-(mo[..., 0] / (.018 + .022 * mo[..., 2])) ** 4) * (mo[..., 2] > .62)
    c1 = cells(P, .00105, 3); net = smooth(.0, .16, c1[..., 1] - c1[..., 0]); pore = cells(P, .0034, 11); hole = np.exp(-(pore[..., 0] / .10) ** 2) * (pore[..., 2] > .35)
    return dict(melanin=.50 + .09 * big + .05 * mid + .035 * small + .28 * spot + 1.0 * mole + .08 * hole, blood=.46 + .09 * red + .07 * mid + .06 * small + .2 * mole + .22 * hole, yellow=.3 * smooth(0, 1, big + .3),
                rough=.50 + .06 * mid + .05 * small + .05 * (1 - net), h=(net - 1) * .000045 - hole * .00007 + noise(P, .0045, 12, 3) * .00006)
