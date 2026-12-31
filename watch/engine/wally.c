// See wally.h. One thread at a time, please, but it needn't always be the same one.
#include "wally.h"
#include "quickjs/quickjs.h"
#include <stdlib.h>
#include <string.h>

struct Wally { JSRuntime *run; JSContext *c; WallyHost host; };
enum { ASK, WAIT, FILES, KEPT, KEEP, SAVED, SAVE, MEASURE, NOTE, GATHERED, DOORS };
static const char *const NAMES[DOORS] = { "ask", "wait", "file", "kept", "keep", "saved", "save", "measure", "log", "gathered" };

static void complain(Wally *w) { // about whatever has just gone wrong
    JSValue wrong = JS_GetException(w->c), where = JS_IsObject(wrong) ? JS_GetPropertyStr(w->c, wrong, "stack") : JS_UNDEFINED;
    const char *what = JS_ToCString(w->c, wrong), *line = JS_IsString(where) ? JS_ToCString(w->c, where) : NULL;
    if (what) w->host.note(w->host.me, what);
    if (line) w->host.note(w->host.me, line);
    JS_FreeCString(w->c, what); JS_FreeCString(w->c, line); JS_FreeValue(w->c, where); JS_FreeValue(w->c, wrong);
}
static JSValue words(JSContext *c, char *text) { JSValue v = text ? JS_NewString(c, text) : JS_NULL; free(text); return v; }

static JSValue door(JSContext *c, JSValueConst self, int count, JSValueConst *v, int which) {
    (void)self;
    const WallyHost *h = &((Wally *)JS_GetContextOpaque(c))->host;
    if (which == GATHERED) { h->gathered(h->me); return JS_UNDEFINED; }
    if (count < 1) return JS_UNDEFINED;
    if (which == ASK || which == WAIT) {
        int32_t id; double ms = 0; const char *address;
        if (JS_ToInt32(c, &id, v[0])) return JS_EXCEPTION;
        if (which == WAIT) { if (count > 1 && JS_ToFloat64(c, &ms, v[1])) return JS_EXCEPTION; h->wait(h->me, id, ms); return JS_UNDEFINED; }
        if (count < 2 || !(address = JS_ToCString(c, v[1]))) return JS_EXCEPTION;
        h->ask(h->me, id, address); JS_FreeCString(c, address); return JS_UNDEFINED;
    }
    const char *name = JS_ToCString(c, v[0]), *more = NULL; JSValue out = JS_UNDEFINED;
    if (!name) return JS_EXCEPTION;
    switch (which) {
    case FILES: out = words(c, h->file(h->me, name)); break;
    case KEPT: out = words(c, h->kept(h->me, name)); break;
    case SAVED: out = words(c, h->saved(h->me, name)); break;
    case NOTE: h->note(h->me, name); break;
    case KEEP: case SAVE:
        if (count < 2 || !(more = JS_ToCString(c, v[1]))) out = JS_EXCEPTION; else (which == KEEP ? h->keep : h->save)(h->me, name, more);
        break;
    case MEASURE: {
        double size = 0; int32_t weight = 500;
        if (count < 3 || JS_ToFloat64(c, &size, v[1]) || JS_ToInt32(c, &weight, v[2]) || (count > 3 && !(more = JS_ToCString(c, v[3])))) out = JS_EXCEPTION; else out = JS_NewFloat64(c, h->measure(h->me, name, size, weight, more ? more : ""));
    } }
    JS_FreeCString(c, more); JS_FreeCString(c, name);
    return out;
}

static void settle(Wally *w) { JSContext *c; for (int left = 1; left; ) if ((left = JS_ExecutePendingJob(w->run, &c)) < 0) complain(w); } // whatever was waiting on what's just happened
static char *finish(Wally *w, JSValue out) {
    char *text = NULL;
    if (JS_IsPromise(out)) { // it waited on something else in here
        settle(w);
        JSPromiseStateEnum how = JS_PromiseState(w->c, out); JSValue said = JS_PromiseResult(w->c, out);
        JS_FreeValue(w->c, out); out = how == JS_PROMISE_REJECTED ? JS_Throw(w->c, said) : said;
        if (how == JS_PROMISE_PENDING) w->host.note(w->host.me, "It never finished, because it's waiting for the app");
    }
    if (JS_IsException(out)) complain(w);
    else if (JS_IsString(out)) { size_t length; const char *s = JS_ToCStringLen(w->c, &length, out); if (s && (text = malloc(length + 1))) memcpy(text, s, length + 1); JS_FreeCString(w->c, s); }
    JS_FreeValue(w->c, out); settle(w);
    return text;
}
static JSValue call(Wally *w, const char *name, int count, JSValue *v) {
    JSValue all = JS_GetGlobalObject(w->c), it = JS_GetPropertyStr(w->c, all, "wally"), f = JS_GetPropertyStr(w->c, it, name), out = JS_Call(w->c, f, it, count, (JSValueConst *)v);
    JS_FreeValue(w->c, f); JS_FreeValue(w->c, it); JS_FreeValue(w->c, all);
    for (int i = 0; i < count; i++) JS_FreeValue(w->c, v[i]);
    return out;
}

Wally *wally_open(WallyHost host, const char *code, size_t length, size_t room) {
    Wally *w = calloc(1, sizeof *w); if (!w) return NULL;
    w->host = host; w->run = JS_NewRuntime(); w->c = w->run ? JS_NewContext(w->run) : NULL;
    if (!w->c) { host.note(host.me, "No room for a brain"); wally_close(w); return NULL; }
    JS_SetContextOpaque(w->c, w); JS_SetMemoryLimit(w->run, room); JS_SetMaxStackSize(w->run, 256 << 10); // a thread of the watch's has 512 KB
    JSValue all = JS_GetGlobalObject(w->c), tv = JS_NewObject(w->c);
    for (int i = 0; i < DOORS; i++) JS_SetPropertyStr(w->c, tv, NAMES[i], JS_NewCFunctionMagic(w->c, door, NAMES[i], 0, JS_CFUNC_generic_magic, i));
    JS_SetPropertyStr(w->c, all, "tv", tv); JS_FreeValue(w->c, all);
    JSValue out = JS_Eval(w->c, code, length, "brain", JS_EVAL_TYPE_GLOBAL); int wrong = JS_IsException(out);
    free(finish(w, out));
    if (wrong) { wally_close(w); return NULL; }
    return w;
}
char *wally_call(Wally *w, const char *name, const char *things) {
    JS_UpdateStackTop(w->run);
    JSValue list = JS_ParseJSON(w->c, things, strlen(things), "things"), v[4]; if (JS_IsException(list)) return finish(w, list);
    int32_t count = 0; JSValue size = JS_GetPropertyStr(w->c, list, "length"); JS_ToInt32(w->c, &count, size); JS_FreeValue(w->c, size);
    if (count > 4) count = 4;
    for (int i = 0; i < count; i++) v[i] = JS_GetPropertyUint32(w->c, list, i);
    JS_FreeValue(w->c, list);
    return finish(w, call(w, name, count, v));
}
static void bring(Wally *w, const char *name, JSValue to, int status, const char *body, size_t length, int packed, const char *retry) {
    JSValue v[] = { to, JS_NewInt32(w->c, status), packed ? JS_NewUint8ArrayCopy(w->c, (const uint8_t *)body, length) : JS_NewStringLen(w->c, length ? body : "", length), JS_NewString(w->c, retry) };
    free(finish(w, call(w, name, 4, v)));
}
void wally_answered(Wally *w, int id, int status, const char *body, size_t length, int packed, const char *retry) { JS_UpdateStackTop(w->run); bring(w, "answered", JS_NewInt32(w->c, id), status, body, length, packed, retry); }
void wally_landed(Wally *w, const char *feed, int status, const char *body, size_t length, int packed, const char *retry) { JS_UpdateStackTop(w->run); bring(w, "landed", JS_NewString(w->c, feed), status, body, length, packed, retry); }
size_t wally_room(Wally *w) { JSMemoryUsage use; JS_ComputeMemoryUsage(w->run, &use); return (size_t)use.malloc_size; }
void wally_close(Wally *w) {
    if (!w) return;
    if (w->c) { JS_UpdateStackTop(w->run); JS_FreeContext(w->c); }
    if (w->run) JS_FreeRuntime(w->run);
    free(w);
}
