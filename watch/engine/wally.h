// The small engine that runs the brain on the watch, because a watch has no JavaScript of its own. It's QuickJS-ng, as it comes (see quickjs/),
// behind these few doors, so Swift never meets one of its values: they're packed differently on the watch's chip.
#ifndef WALLY_H
#define WALLY_H
#include <stddef.h>

/// What the brain asks of the app: `tv`, in apple-tv/brain/host.js. `me` is handed back each time. Whatever gives back words makes them with strdup(), or gives NULL for none.
typedef struct {
    void *me;
    void (*ask)(void *me, int id, const char *address);
    void (*wait)(void *me, int id, double ms);
    char *(*file)(void *me, const char *name);
    char *(*kept)(void *me, const char *name);
    void (*keep)(void *me, const char *name, const char *text);
    char *(*saved)(void *me, const char *name);
    void (*save)(void *me, const char *name, const char *text);
    double (*measure)(void *me, const char *words, double size, int weight, const char *face);
    void (*note)(void *me, const char *text);
    void (*gathered)(void *me);
} WallyHost;

typedef struct Wally Wally;

/// Opens a brain and runs its code, which ends with a zero that `length` doesn't count. `room` is the most memory it may take. NULL if that isn't enough or the code won't run, and `note` hears why.
Wally *wally_open(WallyHost host, const char *code, size_t length, size_t room);
/// Calls something the brain offers (see main.js), with a list of things written as JSON. Gives back its words, to be freed with free(), or NULL for none.
/// Something that has to wait for the app can't be called like this, but it may wait on things in the brain itself.
char *wally_call(Wally *w, const char *name, const char *things);
/// An answer from the internet, which can be too long to be worth writing as JSON. `packed` says it isn't words, so the brain gets its bytes.
void wally_answered(Wally *w, int id, int status, const char *body, size_t length, int packed, const char *retry);
/// The same, for one of the feeds that was booked while the app was shut.
void wally_landed(Wally *w, const char *feed, int status, const char *body, size_t length, int packed, const char *retry);
/// How much memory it holds now.
size_t wally_room(Wally *w);
void wally_close(Wally *w);
#endif
