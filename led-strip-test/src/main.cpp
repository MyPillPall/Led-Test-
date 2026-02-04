#include <Arduino.h>
#include <ArduinoJson.h>
#include <FastLED.h>
#include <math.h>

#define LED_PIN 21
#define NUM_LEDS 60
#define LED_TYPE WS2811
#define COLOR_ORDER GRB

static CRGB leds[NUM_LEDS];

enum PatternMode {
  PATTERN_SOLID = 0,
  PATTERN_RAINBOW,
  PATTERN_CHASE,
  PATTERN_PULSE,
  PATTERN_TWINKLE,
};

struct LedState {
  bool power = true;
  uint8_t brightness = 128;
  CRGB color = CRGB(255, 51, 102);
  PatternMode pattern = PATTERN_SOLID;
  uint8_t speed = 50;          // 1..100
  uint16_t segment_start = 0;
  uint16_t segment_length = NUM_LEDS;
};

static LedState state;
static uint32_t last_update = 0;
static const uint32_t min_update_ms = 20;
static uint32_t last_twinkle = 0;

static void print_led_help() {
  Serial.println("LED cmds:");
  Serial.println("  led help");
  Serial.println("  led on|off");
  Serial.println("  led brightness <0-255>");
  Serial.println("  (JSON) {power,color,brightness,pattern,speed,segmentStart,segmentLength}");
}

static bool parse_hex_color(const char *value, CRGB &out) {
  if (!value) return false;
  if (value[0] != '#' || strlen(value) != 7) return false;
  char buf[3] = {0, 0, 0};
  buf[0] = value[1];
  buf[1] = value[2];
  uint8_t r = static_cast<uint8_t>(strtoul(buf, nullptr, 16));
  buf[0] = value[3];
  buf[1] = value[4];
  uint8_t g = static_cast<uint8_t>(strtoul(buf, nullptr, 16));
  buf[0] = value[5];
  buf[1] = value[6];
  uint8_t b = static_cast<uint8_t>(strtoul(buf, nullptr, 16));
  out = CRGB(r, g, b);
  return true;
}

static void apply_json_update(const String &line) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, line);
  if (err) {
    Serial.print("JSON error: ");
    Serial.println(err.c_str());
    return;
  }

  if (doc.containsKey("power")) {
    state.power = doc["power"].as<bool>();
  }
  if (doc.containsKey("brightness")) {
    int val = doc["brightness"].as<int>();
    val = constrain(val, 0, 255);
    state.brightness = static_cast<uint8_t>(val);
    FastLED.setBrightness(state.brightness);
  }
  if (doc.containsKey("color")) {
    const char *color = doc["color"];
    parse_hex_color(color, state.color);
  }
  if (doc.containsKey("pattern")) {
    const char *pattern = doc["pattern"];
    if (pattern) {
      if (!strcmp(pattern, "solid")) state.pattern = PATTERN_SOLID;
      else if (!strcmp(pattern, "rainbow")) state.pattern = PATTERN_RAINBOW;
      else if (!strcmp(pattern, "chase")) state.pattern = PATTERN_CHASE;
      else if (!strcmp(pattern, "pulse")) state.pattern = PATTERN_PULSE;
      else if (!strcmp(pattern, "twinkle")) state.pattern = PATTERN_TWINKLE;
    }
  }
  if (doc.containsKey("speed")) {
    int val = doc["speed"].as<int>();
    val = constrain(val, 1, 100);
    state.speed = static_cast<uint8_t>(val);
  }
  if (doc.containsKey("segmentStart")) {
    int val = doc["segmentStart"].as<int>();
    val = constrain(val, 0, NUM_LEDS - 1);
    state.segment_start = static_cast<uint16_t>(val);
  }
  if (doc.containsKey("segmentLength")) {
    int val = doc["segmentLength"].as<int>();
    val = constrain(val, 1, NUM_LEDS);
    state.segment_length = static_cast<uint16_t>(val);
  }
}

static void handle_text_command(const String &line) {
  if (line.length() == 0) return;

  String lowered = line;
  lowered.toLowerCase();
  if (!lowered.startsWith("led")) return;

  if (lowered == "led help") {
    print_led_help();
    return;
  }
  if (lowered == "led on") {
    state.power = true;
    Serial.println("LED anim on");
    return;
  }
  if (lowered == "led off") {
    state.power = false;
    FastLED.clear(true);
    Serial.println("LED anim off");
    return;
  }
  if (lowered.startsWith("led brightness ")) {
    int val = lowered.substring(strlen("led brightness ")).toInt();
    val = constrain(val, 0, 255);
    state.brightness = static_cast<uint8_t>(val);
    FastLED.setBrightness(state.brightness);
    Serial.print("brightness=");
    Serial.println(state.brightness);
    return;
  }

  Serial.println("Unknown LED command. Try: led help");
}

static void handle_serial() {
  if (!Serial.available()) return;

  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line.length() == 0) return;

  if (line.startsWith("{")) {
    apply_json_update(line);
    return;
  }

  handle_text_command(line);
}

void setup() {
  Serial.begin(115200);
  delay(200);
  FastLED.addLeds<LED_TYPE, LED_PIN, COLOR_ORDER>(leds, NUM_LEDS);
  FastLED.setBrightness(state.brightness);
  FastLED.clear(true);
  Serial.print("LED strip ready. Pin ");
  Serial.print(LED_PIN);
  Serial.print(", count ");
  Serial.println(NUM_LEDS);
  Serial.println("Type: led help");

  // Quick power-on sanity: brief red flash.
  leds[0] = CRGB::Red;
  FastLED.show();
  delay(150);
  FastLED.clear(true);
}

void loop() {
  handle_serial();

  uint32_t now = millis();
  if (now - last_update < min_update_ms) return;
  last_update = now;

  if (!state.power) {
    FastLED.clear(true);
    return;
  }

  uint16_t seg_start = state.segment_start;
  uint16_t seg_len = state.segment_length;
  if (seg_start >= NUM_LEDS) seg_start = 0;
  if (seg_len == 0 || seg_len > NUM_LEDS) seg_len = NUM_LEDS;
  uint16_t seg_end = seg_start + seg_len;
  if (seg_end > NUM_LEDS) seg_end = NUM_LEDS;

  for (uint16_t i = 0; i < NUM_LEDS; ++i) {
    leds[i] = CRGB::Black;
  }

  if (state.pattern == PATTERN_SOLID) {
    for (uint16_t i = seg_start; i < seg_end; ++i) {
      leds[i] = state.color;
    }
  } else if (state.pattern == PATTERN_RAINBOW) {
    uint8_t base = static_cast<uint8_t>((now * state.speed) / 12);
    for (uint16_t i = seg_start; i < seg_end; ++i) {
      leds[i] = CHSV(base + static_cast<uint8_t>(i * 4), 255, 255);
    }
  } else if (state.pattern == PATTERN_CHASE) {
    uint16_t length = seg_end - seg_start;
    if (length > 0) {
      uint16_t pos = (now * state.speed / 25) % length;
      leds[seg_start + pos] = state.color;
    }
  } else if (state.pattern == PATTERN_PULSE) {
    float phase = (now * state.speed) / 600.0f;
    float wave = (sinf(phase * 2.0f * PI) + 1.0f) * 0.5f;
    uint8_t level = static_cast<uint8_t>(wave * 255.0f);
    CRGB color = state.color;
    color.nscale8_video(level);
    for (uint16_t i = seg_start; i < seg_end; ++i) {
      leds[i] = color;
    }
  } else if (state.pattern == PATTERN_TWINKLE) {
    if (now - last_twinkle > 60) {
      last_twinkle = now;
      for (uint16_t i = seg_start; i < seg_end; ++i) {
        if (random8() < (state.speed / 2 + 5)) {
          uint8_t sparkle = random8(120, 255);
          CRGB color = state.color;
          color.nscale8_video(sparkle);
          leds[i] = color;
        } else {
          leds[i] = CRGB::Black;
        }
      }
    }
  }
  FastLED.show();
}
