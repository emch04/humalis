/**
 * fenetre.m : la fenêtre du monde simulé sur le Mac (`humalis lancer … --monde … --voir`), avec le rendu OpenGL
 * classique de MuJoCo (mjr) dans une vue Cocoa, sans autre bibliothèque. La caméra suit le premier robot ; glisser
 * tourne autour de lui, la molette rapproche ou éloigne. Fermer la fenêtre arrête la simulation.
 *
 * Linux et Windows : la fenêtre n'est pas encore écrite (la simulation tourne sans elle et le dit).
 */
export const FENETRE_MAC_M = String.raw`// fenetre.m : la fenêtre du monde simulé (produit par Humalis), sur le Mac.
#define GL_SILENCE_DEPRECATION 1
#import <Cocoa/Cocoa.h>
#import <OpenGL/gl.h>
#include <mujoco/mujoco.h>

static NSWindow *hm_fenetre = nil;
static NSOpenGLView *hm_vue = nil;
static mjvCamera hm_camera;
static mjvOption hm_options;
static mjvScene hm_scene;
static mjrContext hm_contexte;
static bool hm_fermee = false;
static NSPoint hm_souris;

@interface HMDelegue : NSObject <NSWindowDelegate>
@end
@implementation HMDelegue
- (void)windowWillClose:(NSNotification *)n { (void)n; hm_fermee = true; }
@end
static HMDelegue *hm_delegue = nil;

int hm_fenetre_ouvrir(const mjModel *m, const char *titre) {
  @autoreleasepool {
    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    NSOpenGLPixelFormatAttribute attributs[] = {
      NSOpenGLPFAOpenGLProfile, NSOpenGLProfileVersionLegacy,
      NSOpenGLPFADoubleBuffer, NSOpenGLPFADepthSize, 24, NSOpenGLPFAStencilSize, 8,
      NSOpenGLPFAMultisample, NSOpenGLPFASampleBuffers, 1, NSOpenGLPFASamples, 4, 0,
    };
    NSOpenGLPixelFormat *format = [[NSOpenGLPixelFormat alloc] initWithAttributes:attributs];
    if (!format) { fprintf(stderr, "monde : OpenGL n'est pas disponible ; la simulation tourne sans fenêtre.\n"); return 1; }
    NSRect cadre = NSMakeRect(80, 80, 1200, 800);
    hm_fenetre = [[NSWindow alloc] initWithContentRect:cadre styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskResizable | NSWindowStyleMaskMiniaturizable backing:NSBackingStoreBuffered defer:NO];
    [hm_fenetre setTitle:[NSString stringWithUTF8String:titre]];
    hm_vue = [[NSOpenGLView alloc] initWithFrame:cadre pixelFormat:format];
    [hm_vue setWantsBestResolutionOpenGLSurface:YES];
    [hm_fenetre setContentView:hm_vue];
    hm_delegue = [HMDelegue new];
    [hm_fenetre setDelegate:hm_delegue];
    [hm_fenetre makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
    [NSApp finishLaunching];
    [[hm_vue openGLContext] makeCurrentContext];
    mjv_defaultCamera(&hm_camera);
    mjv_defaultOption(&hm_options);
    mjv_defaultScene(&hm_scene);
    mjr_defaultContext(&hm_contexte);
    mjv_makeScene(m, &hm_scene, 4000);
    mjr_makeContext(m, &hm_contexte, mjFONTSCALE_150);
    hm_camera.type = mjCAMERA_TRACKING;
    hm_camera.distance = 2.5;
    hm_camera.elevation = -30;
    hm_camera.azimuth = 135;
  }
  return 0;
}

int hm_fenetre_dessiner(const mjModel *m, mjData *d, int corps) {
  @autoreleasepool {
    for (;;) {
      NSEvent *e = [NSApp nextEventMatchingMask:NSEventMaskAny untilDate:nil inMode:NSDefaultRunLoopMode dequeue:YES];
      if (!e) break;
      if ([e type] == NSEventTypeLeftMouseDown) hm_souris = [e locationInWindow];
      else if ([e type] == NSEventTypeLeftMouseDragged) {
        NSPoint p = [e locationInWindow];
        hm_camera.azimuth -= (p.x - hm_souris.x) * 0.4;
        hm_camera.elevation -= (p.y - hm_souris.y) * 0.4;
        if (hm_camera.elevation > -5) hm_camera.elevation = -5;
        if (hm_camera.elevation < -89) hm_camera.elevation = -89;
        hm_souris = p;
      } else if ([e type] == NSEventTypeScrollWheel) {
        hm_camera.distance *= 1 - [e scrollingDeltaY] * 0.01;
        if (hm_camera.distance < 0.3) hm_camera.distance = 0.3;
        if (hm_camera.distance > 30) hm_camera.distance = 30;
      }
      [NSApp sendEvent:e];
    }
    if (hm_fermee) return 1;
    hm_camera.trackbodyid = corps;
    [[hm_vue openGLContext] makeCurrentContext];
    NSRect pixels = [hm_vue convertRectToBacking:[hm_vue bounds]];
    mjrRect vue = { 0, 0, (int)pixels.size.width, (int)pixels.size.height };
    mjv_updateScene(m, d, &hm_options, NULL, &hm_camera, mjCAT_ALL, &hm_scene);
    mjr_render(vue, &hm_scene, &hm_contexte);
    char temps[64];
    snprintf(temps, sizeof temps, "%.2f s", d->time);
    mjr_overlay(mjFONT_NORMAL, mjGRID_TOPLEFT, vue, temps, NULL, &hm_contexte);
    [[hm_vue openGLContext] flushBuffer];
  }
  return 0;
}

void hm_fenetre_fermer(void) {
  mjr_freeContext(&hm_contexte);
  mjv_freeScene(&hm_scene);
  if (hm_fenetre && !hm_fermee) [hm_fenetre close];
}
`;
