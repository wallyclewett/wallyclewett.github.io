/// What the graphics chip draws on the map, dot by dot. It's compiled when the app starts, so building the app needs nothing but Xcode.
/// The swell is the page's own (see DRAW in swell.js): crests arrive as often as the forecast says, and bend round the headlands.
enum Shader {
    static let code = """
    #include <metal_stdlib>
    using namespace metal;

    struct Weather { // the same as in MapView.swift
        float4 photo, water;     // where they go: left, top, width and height, in dots
        float2 size, way, blow;  // the panel in dots, and which way the swell and the wind are going
        float rem, gap, beat, time, height, cover, night, swell, dots;
    };
    constant float3 SHADE = float3(.0157, .1294, .2275); // #04213a
    constexpr sampler soft(filter::linear, mip_filter::linear, address::clamp_to_edge);

    float ease(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
    float hash(float2 p) { p = fract(p * float2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float noise(float2 p) { float2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + float2(1, 0)), f.x), mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y); }
    // The panel fades out to the right, and darkens behind the time and at the foot. In points.
    float fade(float x) { return 1. - clamp((x - 500.) / 222., 0., 1.); }
    float shade(float y) { float t = y / 300.; return t < .3 ? .96 : t < .62 ? mix(.96, .72, (t - .3) / .32) : t < 1. ? mix(.72, 0., (t - .62) / .38) : .7 * clamp((y - 990.) / 90., 0., 1.); }

    float4 at(texture2d<float> field, int2 i) { return field.read(uint2(clamp(i, int2(0), int2(179, 409)))); }
    float4 look(texture2d<float> field, float2 m) { m = m / 40. - .5; int2 i = int2(floor(m)); float2 f = fract(m); return mix(mix(at(field, i), at(field, i + int2(1, 0)), f.x), mix(at(field, i + int2(0, 1)), at(field, i + int2(1, 1)), f.x), f.y); }
    // White horses: a fleck of foam that rises, slides downwind and fades. More of them as the wind builds.
    float horses(float2 m, constant Weather &s) {
        float2 cell = floor(m); float id = hash(cell), turn = s.time / (2. + 2. * hash(cell + 9.)) + id * 17., n = floor(turn), age = turn - n;
        if (hash(cell + n * 3.7) > s.cover) return 0.;
        float2 d = m - cell - .22 - .56 * float2(hash(cell + n + 1.3), hash(cell + n + 5.1));
        d = float2(dot(d, s.blow) - .14 * age, dot(d, float2(-s.blow.y, s.blow.x)));
        return ease(1., .25, length(float2(d.x + 3. * d.y * d.y, d.y) * float2(17., 6.))) * sin(3.1416 * age);
    }
    float4 swell(float2 px, constant Weather &s, texture2d<float> water, texture2d<float> field) {
        float2 p = (px - s.water.xy) / s.water.zw, m = p * float2(7200., 16400.);
        float wet = any(p < 0.) || any(p > 1.) ? 0. : water.sample(soft, p).r;
        if (wet < .02 || s.swell <= 0.) return float4(0.);
        float4 f = look(field, m);
        float u = f.x / s.gap, along = dot(m, float2(-s.way.y, s.way.x)) / s.gap, ride = u - s.beat, bunch = ease(1000., 120., f.z);
        float phase = ride + .7 * noise(float2(along * .11, ride * .35)) + .22 * noise(float2(along * .45, ride * .9 + 9.));
        float c = saturate(.5 + .5 * cos(6.2832 * phase)), drift = u - .5 * s.beat; // sets travel at half the speed of the waves in them
        float set = ease(.28, .78, .55 * noise(float2(along * .09 + 7., drift * .28)) + .45 * noise(float2(along * .26, drift * .9 + 3.)));
        float tall = clamp(s.height / 1.4, .35, 1.2), power = f.y * tall;
        float light = pow(c, mix(3.5, 6., bunch)) * mix(.05 + .38 * set, .2 + .5 * set, bunch) * power;
        float dark = pow(1. - c, 1.6) * (.08 + .24 * set) * power;
        float surf = 70. + 95. * s.height, spill = ease(surf, surf * .3, f.z) * min(1., f.y * 1.5) * ease(.15, .5, s.height);
        light = max(light, spill * exp(-3.2 * fract(-phase)) * (.45 + .55 * noise(m / 24. + 40.)));
        light = max(light, horses(px / s.rem / .95, s) * ease(40., 160., f.z) * .8);
        return float4(float3(.9, .97, 1.) * light + float3(0., .05, .12) * dark * (1. - light), light + dark * (1. - light)) * wet * s.swell;
    }

    float3 toned(float3 c, float bright, float rich) { c *= bright; return saturate(mix(float3(dot(c, float3(.213, .715, .072))), c, rich)); }
    struct Everywhere { float4 at [[position]]; };
    vertex Everywhere sheet(uint i [[vertex_id]]) { return { float4(i == 1 ? 3. : -1., i == 2 ? 3. : -1., 0., 1.) }; }
    fragment float4 map(Everywhere in [[stage_in]], constant Weather &s [[buffer(0)]], texture2d<float> photo [[texture(0)]], texture2d<float> water [[texture(1)]], texture2d<float> field [[texture(2)]]) {
        float2 px = in.at.xy, pt = px / s.dots;
        float3 c = photo.sample(soft, (px - s.photo.xy) / s.photo.zw).rgb;
        c = mix(toned(c, .88, 1.06), saturate((toned(c, .46, .82) - .5) * 1.06 + .5), s.night);
        float4 ink = swell(px, s, water, field) * mix(1., .55, s.night);
        c = mix(ink.rgb + c * (1. - ink.a), SHADE, shade(pt.y));
        float m = fade(pt.x);
        return float4(c * m, m);
    }

    // The wind: a streak has a bright head and a tail that thins out behind it.
    struct Streak { float2 head, way; float tail; }; // in points
    struct Mark { float4 at [[position]]; float2 spot; float tail; };
    vertex Mark blow(uint v [[vertex_id]], uint i [[instance_id]], constant Weather &s [[buffer(0)]], constant Streak *list [[buffer(1)]]) {
        Streak k = list[i]; float room = .065 * s.rem / s.dots + 1.;
        float2 spot = float2(v & 1 ? room : -k.tail - room, v & 2 ? room : -room), at = k.head + k.way * spot.x + float2(-k.way.y, k.way.x) * spot.y;
        return { float4(at * s.dots / s.size * float2(2., -2.) + float2(-1., 1.), 0., 1.), spot, k.tail };
    }
    fragment float4 streak(Mark in [[stage_in]], constant Weather &s [[buffer(0)]]) {
        const float width[3] = { .07, .1, .13 }, solid[3] = { .25, .4, .7 }, length_[3] = { 1., .67, .34 };
        float clear = 1.; float2 pt = in.at.xy / s.dots;
        for (int i = 0; i < 3; i++) {
            float off = length(float2(in.spot.x - clamp(in.spot.x, -in.tail * length_[i], 0.), in.spot.y)) * s.dots - width[i] * s.rem / 2.;
            clear *= 1. - solid[i] * clamp(.5 - off, 0., 1.);
        }
        float a = (1. - clear) * fade(pt.x);
        return float4(mix(float3(1.), SHADE, shade(pt.y)) * a, a);
    }
    """
}
