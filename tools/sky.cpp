// Bake an original, seamless lat-long matte. Linear angles are in radians.
// The lower third of the dome is obscured by the far mountain field.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
using namespace std;
struct RGB {
  float r, g, b;
  RGB operator+(RGB a) const { return {r + a.r, g + a.g, b + a.b}; }
  RGB operator-(RGB a) const { return {r - a.r, g - a.g, b - a.b}; }
  RGB operator*(float t) const { return {r * t, g * t, b * t}; }
};
inline float range(float x) { return min(1.f, max(0.f, x)); }
inline float ss(float a, float b, float x) {
  float t = range((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
template <class T> T lerp(T x, T y, float a) { return x + (y - x) * a; }
static float n[256 * 256];
inline float noise(float x, float y) {
  int i = floor(x), j = floor(y);
  float u = x - i, v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  int a = (i & 255), b = (i + 1) & 255, c = (j & 255) * 256,
      d = ((j + 1) & 255) * 256;
  return lerp(lerp(n[a + c], n[b + c], u), lerp(n[a + d], n[b + d], u), v);
}
inline float fbm(float x, float y, int oct = 6, float f = .51f) {
  float s = 0, w = .65;
  for (int k = 0; k < oct; k++) {
    s += noise(x, y) * w;
    float q = 1.66 * x - 1.216 * y;
    y = 1.216 * x + 1.66 * y;
    x = q;
    w *= f;
  }
  return s;
}
float sq(float a) { return a * a; }
float dither() { return float(rand()) / RAND_MAX - .5; }
const float pi = 3.14159265;
inline float wisps(float x, float y) {
  return fbm(x * 1.3 + fbm(.81 * x, 1.1 * y) * .52,
             y * 2.2 + .53 * noise(x * .79, y * 1.4) +
                 .2 * fbm(x * .6, y * .7, 3),
             6, .66);
}
RGB shade(float a, float e) {
  float x = sin(a) * cos(e), y = sin(e), z = cos(a) * cos(e);
  float dot = (.365 * x + .228 * y + z) / sqrtf(1 + .365 * .365 + .228 * .228);
  float sun = powf(max(.0f, dot), 9), warm = powf(.5 + .5 * dot, 2.5);
  float az = a - .35;
  float ca = cos(az), sa = sin(az);
  float X = 6.5 * sa, Y = 6.5 * ca;
  float grain = fbm(X + 4 * y, Y - 19 * y, 5, .66);
  float p = y + grain * .019;
  RGB c = lerp(RGB{255, 171, 154}, RGB{248, 121, 130}, ss(-.02, .155, p));
  c = lerp(c, RGB{137, 114, 184}, ss(.116, .36, p));
  c = lerp(c, RGB{60, 79, 164}, ss(.22, .58, p));
  c = lerp(c, RGB{26, 32, 106}, ss(.49, .98, p));
  c = lerp(c, RGB{132, 139, 215}, (1 - warm) * ss(.4, 0, p) * .69);
  c = lerp(c, RGB{255, 193, 117}, sun * .73);
  c = lerp(c, RGB{255, 224, 156}, pow(max(dot, 0.f), 35.f) * .7f);
  // drifting high-altitude ribbons, formed from two different horizontal planes
  float f = 1 / max(.105f, y + .032f), u = x * f, v = z * f;
  float hi = wisps(u * 1.3 + 11, v * 1.03 + 1);
  float layer = ss(.05, .94, hi + .12 * fbm(X + 2 * y, Y + 4 * y)) *
                ss(.85, .42, p) * ss(.08, .25, p);
  c = lerp(c, lerp(RGB{255, 104, 152}, RGB{255, 197, 139}, warm), layer * .84);
  float hairs = wisps(u * 4 + 5, v * 2.3 + 20) + .34 * hi;
  c = lerp(c, RGB{255, 173, 161},
           ss(.48, 1.55, hairs) * ss(.11, .33, y) * ss(.73, .27, y) * .63);
  // distant, deeply shaded cumulus banks with bands of light on the sunward
  // side
  for (int k = 0; k < 4; k++) {
    float j = k * 47;
    float freq = 1.f + .48f * k;
    float t = 16.f / freq;
    float xx = X * freq + j + 8 * y, yy = Y * freq + j + 19 * y;
    float H = (.26 - .038 * k + .14 * noise(xx * .29, yy * .31) +
               .078 * fbm(xx * .93, yy * .85, 5) +
               .059 * fbm(xx * 2.0, yy * 1.73, 6, .65f));
    float arc = H * (1 - .65f * warm) - p + .01f;
    float detail = fbm(xx * 3 - 55 * y, yy * 3 + 25 * y, 5, .66);
    arc += detail * .023;
    float density = ss(-.01, .014, arc) * ss(.6, .37, p);
    float d = ss(.0, .085, arc + detail * .021);
    float edge = ss(.036, -.006, abs(arc));
    RGB deep = lerp(RGB{64, 69, 156}, RGB{186, 80, 158}, warm);
    RGB glow = lerp(RGB{255, 119, 154}, RGB{255, 213, 152}, warm);
    RGB cl = lerp(glow, deep, d);
    cl = cl + RGB{14, 10, 15} * (grain + detail) + RGB{44, 30, 13} * edge;
    c = lerp(c, cl, density * (.6f + .11f * k));
  }
  // sweeping pink and ultramarine banks higher up
  float D = (y + .12f);
  float X1 = 5.3 * x / max(.18f, D), Y1 = 5.3 * z / max(.18f, D);
  float b = fbm(X1 * .51 - 23, Y1 * .6 + 7, 7, .56) + .12 * wisps(X1, Y1);
  float m = ss(.12, .32, b) * ss(.16, .4, y);
  RGB cusp = lerp(RGB{229, 85, 142}, RGB{255, 170, 128}, warm);
  RGB dark = lerp(RGB{47, 42, 123}, RGB{89, 64, 153}, warm);
  RGB bank = lerp(cusp, dark, ss(.08, .48, b + .05 * grain) * .96);
  bank = lerp(bank, dark, ss(.33, .84, p) * .76);
  bank = bank + RGB{20, 13, 22} * grain;
  c = lerp(c, bank, m * .86);
  c = lerp(c, RGB{252, 162, 164}, ss(.092, -.079, y) * .58);
  return c + RGB{5, 5, 5} * (grain + dither());
}
int main(int argc, char **argv) {
  int w = atoi(argv[1]), h = w * 9 / 32;
  srand(70149);
  for (int i = 0; i < 65536; i++)
    n[i] = dither() * 2;
  printf("P6\n%d %d\n255\n", w, h);
  for (int j = 0; j < h; j++) {
    for (int i = 0; i < w; i++) {
      RGB c = shade(2 * pi * ((i + .5f) / w - .5f),
                    1.5707963f - (j + .5f) / h * 1.76714587f);
      auto p = [](float v) { putchar((int)min(255.f, max(0.f, v + .5f))); };
      p(c.r);
      p(c.g);
      p(c.b);
    }
  }
}
