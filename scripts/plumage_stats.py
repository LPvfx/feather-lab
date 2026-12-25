"""Measures plumage texture in a crop, so a render can be compared with a photograph at the same scale.
 bands: contrast at 1, 2, 4 and 8 px (as % of brightness).  streak: 0 blobs, 1 perfectly aligned lines.  sat/luma: colour and brightness.
usage: plumage_stats.py IMAGE x y w h [scale]"""
import sys, cv2, numpy as np
def stats(im, x, y, w, h, k=1.0):
    c = im[y:y+h, x:x+w].astype('f4') / 255
    if k != 1: c = cv2.resize(c, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    g = cv2.cvtColor(c, cv2.COLOR_BGR2GRAY) ** 2.2; m = g.mean(); B = [g] + [cv2.GaussianBlur(g, (0, 0), s) for s in (1, 2, 4, 8)]
    bands = [(B[i] - B[i+1])[8:-8, 8:-8].std() / m * 100 for i in range(4)]
    s = cv2.GaussianBlur(g, (0, 0), .7); gx, gy = cv2.Sobel(s, cv2.CV_32F, 1, 0), cv2.Sobel(s, cv2.CV_32F, 0, 1); J = [cv2.GaussianBlur(q, (0, 0), 5) for q in (gx*gx, gy*gy, gx*gy)]
    co = np.sqrt((J[0]-J[1])**2 + 4*J[2]**2) / (J[0]+J[1]+1e-9); hsv = cv2.cvtColor(c, cv2.COLOR_BGR2HSV); return bands, float(co.mean()), float(hsv[..., 1].mean()), float(m)
def show(name, r): print(f"{name:26s} bands " + ' '.join(f'{b:5.1f}' for b in r[0]) + f"  streak {r[1]:.2f}  sat {r[2]:.2f}  luma {r[3]:.3f}")
if __name__ == '__main__': a = sys.argv; show(a[1].split('/')[-1], stats(cv2.imread(a[1]), *map(int, a[2:6]), float(a[6]) if len(a) > 6 else 1))
