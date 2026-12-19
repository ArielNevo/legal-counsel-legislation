"""Instruments for the music of the films: everything is computed here, with no samples and no service. From Ariel's film series."""
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
SR = 48000; rng = np.random.default_rng(7)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def t_(d): return np.arange(int(d * SR)) / SR


def env(n, a=0.005, r=0.2):
    e = np.ones(n); A = min(n, max(1, int(a * SR))); e[:A] = np.linspace(0, 1, A)
    Rr = min(n - A, max(1, int(r * SR)))
    if Rr > 0: e[-Rr:] *= np.linspace(1, 0, Rr) ** 2
    return e


def lp(x, fc, o=2): return sosfilt(butter(o, min(fc, SR / 2 * 0.95), 'low', fs=SR, output='sos'), x)
def hp(x, fc, o=2): return sosfilt(butter(o, fc, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def marimba(m, d=1.2):
    t = t_(d); f = hz(m)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 4) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 14) + 0.12 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 30)
    return x * env(len(t), 0.002, 0.05)


def bell(m, d=2.5, dec=1.6):
    t = t_(d); f = hz(m)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * dec * (1 + r / 3)) for r, a in [(1, 1), (2.0, 0.5), (2.76, 0.35), (5.4, 0.18), (8.93, 0.08)])
    return x * env(len(t), 0.001, 0.1)


def piano(m, d=2.4, vel=0.8):
    t = t_(d); f = hz(m); B = 0.0004; x = 0
    for k in range(1, 11):
        fk = f * k * np.sqrt(1 + B * k * k)
        x = x + (vel ** (k * 0.3)) / (k ** 1.1) * np.sin(2 * np.pi * fk * t + rng.uniform(0, 6)) * np.exp(-t * (0.6 + k * 0.45) * (f / 260) ** 0.3)
    x += 0.02 * lp(rng.normal(0, 1, len(t)), 3000) * np.exp(-t * 60)
    return x * env(len(t), 0.002, 0.3)


def saw(f, t, phase=0): return 2 * ((f * t + phase) % 1) - 1


def pad(m, d, bright=1800, att=1.2, rel=1.5, voices=5, vib=0.004):
    t = t_(d); f = hz(m); x = 0
    for v in range(voices):
        det = 1 + (v - (voices - 1) / 2) * 0.0035
        x = x + saw(f * det * (1 + vib * np.sin(2 * np.pi * 5.2 * t + v)), t, rng.uniform())
    return lp(x / voices, bright, 2) * env(len(t), att, rel)

def bass(m, d, dec=2.0):
    t = t_(d); f = hz(m); x = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.1 * np.sin(6 * np.pi * f * t)
    return x * np.exp(-t * dec) * env(len(t), 0.004, 0.08)


def sub(m, d): t = t_(d); return np.sin(2 * np.pi * hz(m) * t) * env(len(t), 2.0, 2.0)
def timp(m, d=2.0):
    t = t_(d); f = hz(m) * (1 + 0.03 * np.exp(-t * 8))
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 1.5 * t) * np.exp(-t * 3)) * np.exp(-t * 1.6) + 0.3 * lp(rng.normal(0, 1, len(t)), 300) * np.exp(-t * 12)


# --- mixing --------------------------------------------------------------------------------
class Track:
    def __init__(s, dur): s.L = np.zeros(int(dur * SR) + SR * 6); s.Rr = np.zeros_like(s.L)

    def add(s, x, at, g=1.0, pan=0.0):
        i = int(at * SR)
        if i < 0 or i >= len(s.L): return
        x = x[:len(s.L) - i]; l = np.cos((pan + 1) * np.pi / 4) * g; r = np.sin((pan + 1) * np.pi / 4) * g
        s.L[i:i + len(x)] += x * l; s.Rr[i:i + len(x)] += x * r


def reverb(L, R_, size=2.2, mix=0.25):
    n = int(size * SR); t = np.arange(n) / SR; d = np.exp(-t * 6.9 / size)
    il = lp(rng.normal(0, 1, n), 7000) * d; ir = lp(rng.normal(0, 1, n), 7000) * d
    il[:int(0.012 * SR)] = 0; ir[:int(0.017 * SR)] = 0
    il /= np.sqrt((il ** 2).sum()); ir /= np.sqrt((ir ** 2).sum())
    return L * (1 - mix) + fftconvolve(L, il)[:len(L)] * mix * 3, R_ * (1 - mix) + fftconvolve(R_, ir)[:len(R_)] * mix * 3


MOTIF = [57, 60, 64, 62]          # A C E D: the series question that never resolves
CH = {"Am": [57, 60, 64], "F": [53, 57, 60], "C": [48, 52, 55, 60], "G": [55, 59, 62], "Dm": [50, 53, 57], "E": [52, 56, 59], "Fmaj7": [53, 57, 60, 64]}
