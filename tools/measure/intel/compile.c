// Compiles pairs of shaders with the driver that is loaded and draws nothing: compile <file.vert> <file.frag> [<file.vert> <file.frag> ...]
// With Mesa's no-op device and INTEL_DEBUG=fs,vs the driver prints what it made of each one; the line "@@ file" before it says of which.
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl3.h>
#include <stdio.h>
#include <stdlib.h>

static char *text(const char *name) {
  FILE *f = fopen(name, "rb"); if (!f) { perror(name); exit(1); }
  fseek(f, 0, SEEK_END); long n = ftell(f); rewind(f); char *s = calloc(n + 1, 1); if (fread(s, 1, n, f) != (size_t)n) exit(1); fclose(f); return s;
}
static GLuint shader(GLenum kind, const char *name) {
  char *s = text(name), log[4096]; GLuint o = glCreateShader(kind); GLint ok; glShaderSource(o, 1, (const char **)&s, NULL); glCompileShader(o); free(s);
  glGetShaderiv(o, GL_COMPILE_STATUS, &ok); if (!ok) { glGetShaderInfoLog(o, sizeof log, NULL, log); fprintf(stderr, "@@ failed %s\n%s\n", name, log); } return o;
}
int main(int n, char **a) {
  PFNEGLGETPLATFORMDISPLAYEXTPROC get = (void *)eglGetProcAddress("eglGetPlatformDisplayEXT"); EGLDisplay d = get(EGL_PLATFORM_SURFACELESS_MESA, EGL_DEFAULT_DISPLAY, NULL);
  if (!eglInitialize(d, NULL, NULL)) { fprintf(stderr, "@@ failed: no display\n"); return 1; } eglBindAPI(EGL_OPENGL_ES_API);
  EGLint want[] = { EGL_CONTEXT_MAJOR_VERSION, 3, EGL_NONE }; EGLContext c = eglCreateContext(d, EGL_NO_CONFIG_KHR, EGL_NO_CONTEXT, want); if (!c || !eglMakeCurrent(d, EGL_NO_SURFACE, EGL_NO_SURFACE, c)) { fprintf(stderr, "@@ failed: no context\n"); return 1; }
  fprintf(stderr, "@@ card %s\n", glGetString(GL_RENDERER));
  for (int i = 1; i + 1 < n; i += 2) {
    fprintf(stderr, "@@ %s\n", a[i + 1]); GLuint p = glCreateProgram(), v = shader(GL_VERTEX_SHADER, a[i]), f = shader(GL_FRAGMENT_SHADER, a[i + 1]); GLint ok;
    glAttachShader(p, v); glAttachShader(p, f); glLinkProgram(p); glGetProgramiv(p, GL_LINK_STATUS, &ok);
    if (!ok) { char log[4096]; glGetProgramInfoLog(p, sizeof log, NULL, log); fprintf(stderr, "@@ failed link %s\n%s\n", a[i + 1], log); } glFinish(); glDeleteProgram(p); glDeleteShader(v); glDeleteShader(f);
  }
  fprintf(stderr, "@@ end\n"); return 0;
}
