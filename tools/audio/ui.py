"""Small sounds of the menus: worn steel, short and quiet, never a beep."""
from dsp import *
from hits import layer, thump, done, mono, tail, STEEL, BANG, FIST, CHAIN
from bodies import THUD, SHEET


def ui_move(r): return done(shelf(mix([(layer(r, STEEL, .09, 1.7, .05, cut=1100, top=11000, half=.012), 0, 0, 0), (layer(r, FIST, .06, 1.6, cut=400, half=.01), 0, -5, 0)]), 7000, -6), -24)
def ui_ok(r): return done(mono(tail(mix([(layer(r, STEEL, .3, 1.1, .04, cut=500, half=.03), 0, 0, 0), (layer(r, THUD, .4, 1.3, cut=90, half=.04), 0, -3, 0), (thump(r, 120, 62, .22, .035, .02, 5), 0, -4, 0)]), -18, .4)), -17)
def ui_back(r): return done(mono(mix([(layer(r, STEEL, .2, .8, .04, cut=350, half=.025), 0, 0, 0), (layer(r, FIST, .1, .9, cut=150, half=.02), 0, -4, 0)])), -21)
def ui_start(r): return done(tail(mix([(layer(r, THUD, 1.1, .62, cut=38, half=.14), 0, 0, 0), (layer(r, SHEET, .9, .6, cut=160, top=5000, half=.13), .004, -4, 0), (layer(r, STEEL, 1., .42, cut=180, half=.17), 0, -2, 0), (layer(r, BANG, .6, .6, cut=50, top=3000, half=.08, drive=6), 0, -6, 0), (thump(r, 120, 38, .9, .12, .05, 9), 0, -2, 0), (layer(r, CHAIN, .6, .9, cut=900, half=.13), .07, -9, 0)]), -9, 1.1), -9.5)
def ui_no(r): return done(mono(mix([(layer(r, STEEL, .16, .62, .04, cut=220, top=5200, half=.018), 0, 0, 0), (layer(r, FIST, .1, .8, cut=120, half=.02), 0, -5, 0), (layer(r, STEEL, .16, .55, .04, cut=200, top=4200, half=.016), .085, -2, 0), (layer(r, THUD, .2, 1.1, .04, cut=90, top=1800, half=.025), .085, -5, 0)])), -20)          # a bolt that does not move


MAKE = dict(ui_move=5, ui_ok=2, ui_back=2, ui_start=1, ui_no=1)
if __name__ == '__main__':
    for name, count in MAKE.items():
        for k in range(count): x = globals()[name](rng([sum(map(ord, name)), k])); save(f'{HOME}/out/ui/{name}_{k + 1}.wav', x); m = report(x); print(name, k + 1, m['sec'], 'peak', m['peak'], 'loud', m['loud'], m['bands'])
