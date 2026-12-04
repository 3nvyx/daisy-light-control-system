// secrets.example.h - template for your private settings.
//
// 1. Copy this file to include/secrets.h  (secrets.h is gitignored, so it never gets committed)
// 2. Fill in your Wi-Fi and broker details below.
//
// If secrets.h is missing, the firmware still builds using these placeholders,
// but it will not be able to join Wi-Fi or the broker.
#pragma once

// ---- Wi-Fi -----------------------------------------------------------------
// The ESP32 only supports 2.4 GHz Wi-Fi. On a phone hotspot, turn on
// "Maximise compatibility" (iPhone) or pick the 2.4 GHz band (Android).
#define WIFI_SSID     "your-hotspot-name"
#define WIFI_PASSWORD "your-hotspot-password"

// ---- MQTT broker (cloud relay) ---------------------------------------------
// EMQX Cloud Serverless: copy the address from the deployment Overview page.
// TLS only, port 8883. See docs/demo/emqx-setup.md.
// Leave MQTT_HOST as "" to run without the cloud relay (local REST API only).
#define MQTT_HOST     "<deployment>.<region>.emqxsl.com"
#define MQTT_PORT     8883
// The *device* credential (DAISY_DEVICE_*), NOT the public web credential.
#define MQTT_USERNAME "daisy-device"
#define MQTT_PASSWORD "change-me"

// Bridge ID: used in the topics daisy/<BRIDGE_ID>/cmd|state|status|ack
#define BRIDGE_ID     "daisy-demo-01"

// ---- Which root certificate verifies the broker ----------------------------
//   MQTT_CA_DIGICERT_G2 : EMQX Cloud Serverless (default; same cert as emqxsl-ca.crt)
//   MQTT_CA_ISRG_X1     : brokers that use Let's Encrypt certificates
//   MQTT_CA_CUSTOM      : use MQTT_CA_PEM below
#define MQTT_CA MQTT_CA_DIGICERT_G2

// Only used when MQTT_CA is MQTT_CA_CUSTOM.
// Paste the contents of emqxsl-ca.crt from your EMQX Overview page
// (or your broker's CA file) between the two PEM markers, unchanged.
#define MQTT_CA_PEM R"PEM(
-----BEGIN CERTIFICATE-----
...paste here...
-----END CERTIFICATE-----
)PEM"

// DEBUG ONLY: uncomment to skip certificate checks if TLS keeps failing.
// The connection is still encrypted, but anyone could pretend to be the broker.
// Never leave this on for a real deployment.
// #define MQTT_INSECURE 1

// ---- Local Hue API ---------------------------------------------------------
// This username is always accepted by the local REST API (no link button needed).
#define DEMO_USERNAME "daisy-demo"
