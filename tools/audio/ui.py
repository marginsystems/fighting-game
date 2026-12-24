"""Small sounds of the menus: worn steel, short and quiet, never a beep."""
from dsp import *
from hits import layer, thump, done, mono, tail, STEEL, BANG, FIST, CHAIN
from bodies import THUD


def ui_move(r): return done(shelf(mix([(layer(r, STEEL, .09, 1.7, .05, cut=1100, top=11000, half=.012), 0, 0, 0), (layer(r, FIST, .06, 1.6, cut=400, half=.01), 0, -5, 0)]), 7000, -6), -24)
def ui_ok(r): return done(mono(tail(mix([(layer(r, STEEL, .3, 1.1, .04, cut=500, half=.03), 0, 0, 0), (layer(r, THUD, .4, 1.3, cut=90, half=.04), 0, -3, 0), (thump(r, 120, 62, .22, .035, .02, 5), 0, -4, 0)]), -18, .4)), -17)
def ui_back(r): return done(mono(mix([(layer(r, STEEL, .2, .8, .04, cut=350, half=.025), 0, 0, 0), (layer(r, FIST, .1, .9, cut=150, half=.02), 0, -4, 0)])), -21)
def ui_start(r): return done(tail(mix([(layer(r, BANG, .8, .7, cut=50, half=.1, drive=6), 0, 0, 0), (layer(r, THUD, 1., .7, cut=40, half=.12), 0, -2, 0), (layer(r, STEEL, .8, .55, cut=200, half=.12), 0, -5, 0), (thump(r, 130, 40, .9, .12, .05, 9), 0, -1, 0), (layer(r, CHAIN, .4, .9, cut=1200, half=.1), .06, -14, 0)]), -11, 1.1), -9.5)
def ui_no(r): return done(mono(mix([(layer(r, THUD, .25, 1., .04, cut=80, top=1500, half=.03), 0, 0, 0), (layer(r, THUD, .25, .9, .04, cut=80, top=1300, half=.03), .09, -1, 0)])), -20)


MAKE = dict(ui_move=5, ui_ok=2, ui_back=2, ui_start=1, ui_no=1)
if __name__ == '__main__':
    for name, count in MAKE.items():
        for k in range(count): x = globals()[name](rng([sum(map(ord, name)), k])); save(f'{HOME}/out/ui/{name}_{k + 1}.wav', x); m = report(x); print(name, k + 1, m['sec'], 'peak', m['peak'], 'loud', m['loud'], m['bands'])
