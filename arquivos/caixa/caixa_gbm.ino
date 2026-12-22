// =====================================================================
// Caixa GBM — protótipo
// Apoie um boneco (etiqueta NFC) na caixa e a história toca.
// Tira o boneco, pausa; devolve o mesmo boneco, continua de onde parou.
// Caixa Nobu: luz sempre âmbar (luz de vela). A fita de baixo acende quando a
// caixa liga e fica acesa; o anel de cima acende quando o boneco é encaixado.
// Volume nas bochechas (dois botões).
// Áudio fica no cartão microSD. Boneco novo sem áudio no cartão:
// a caixa baixa uma vez pela internet e guarda; depois toca sem internet.
//
// Placa: ESP32-S3 DevKitC-1 N16R8 (16 MB flash, 8 MB PSRAM)
// Arduino IDE: placa "ESP32S3 Dev Module", PSRAM "OPI PSRAM",
//              Flash Size "16MB", Partition "16M Flash (3MB APP/9.9MB FATFS)"
// Bibliotecas (Gerenciador de Bibliotecas):
//   - ESP32-audioI2S (schreibfaul1)        -> Audio.h
//   - MFRC522 (GithubCommunity / miguelbalboa)
//   - WiFiManager (tzapu)
//   - Adafruit NeoPixel
//   - ArduinoJson (Benoit Blanchon), versão 7
// =====================================================================

#include <Arduino.h>
#include <SPI.h>
#include <SD.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WiFiManager.h>
#include <MFRC522.h>
#include <Adafruit_NeoPixel.h>
#include <Preferences.h>
#include <ArduinoJson.h>
#include <mbedtls/sha256.h>
#include "Audio.h"

// ---------- Pinos ----------
// Amplificador I2S (MAX98357A)
#define I2S_BCLK  4
#define I2S_LRC   5
#define I2S_DOUT  6
// Leitor NFC (RC522) — barramento SPI padrão
#define NFC_SCK   12
#define NFC_MOSI  11
#define NFC_MISO  13
#define NFC_SS    10
#define NFC_RST   9
// Cartão microSD — segundo barramento SPI
#define SD_SCK    14
#define SD_MOSI   15
#define SD_MISO   16
#define SD_CS     17
// Anel de LEDs em volta do boneco (WS2812, 12 LEDs) e fita por baixo da caixa
#define LED_PIN    18
#define LED_QTD    12
#define FITA_PIN   21
#define FITA_QTD   10
// Bochechas: botões de volume (um lado no GPIO, outro no GND)
#define VOL_MENOS  1
#define VOL_MAIS   2
#define VOL_MAX    16   // teto de volume (a escala vai até 21): ajuste com o decibelímetro para ficar em uns 85 dB
#define BRILHO     60   // brilho baixo, para o quarto à noite
#define LUZ_BAIXO  0.5  // fita de baixo: acesa sempre que a caixa está ligada
// Botão BOOT da placa: segurar 5 s para apagar o Wi-Fi salvo
#define BOTAO_PIN 0

// ---------- Servidor (API da caixa) ----------
// Documentação: seção "API da caixa" do guia do protótipo.
#define FIRMWARE "0.2.0"
const char* API_BASE = "https://gbm-api-sxnqb.ondigitalocean.app/caixa/v1";
const char* SERIE    = "GBM-0001";
const char* CODIGO   = "COLE-AQUI-O-CODIGO";   // código de ativação que veio no guia (não publique)
const char* REDE_CAIXA = "GBM-Caixa";   // rede que a caixa cria para configurar o Wi-Fi

// ---------- Objetos ----------
Audio audio;
MFRC522 nfc(NFC_SS, NFC_RST);
SPIClass sdSPI(HSPI);
Adafruit_NeoPixel leds(LED_QTD, LED_PIN, NEO_GRB + NEO_KHZ800);
Adafruit_NeoPixel fita(FITA_QTD, FITA_PIN, NEO_GRB + NEO_KHZ800);
Preferences prefs;             // guarda o token da caixa na memória interna
int volume = 10;
uint32_t acendeuEm = 0;        // quando o boneco foi reconhecido (para a luz nascer devagar)
uint32_t fimEm = 0;            // quando a história acabou (para a luz apagar devagar)

// ---------- Estado ----------
enum Modo { OCIOSO, TOCANDO, PAUSADO, BAIXANDO, ERRO, FIM };  // FIM: história acabou e o boneco segue na caixa
Modo modo = OCIOSO;
String uidAtual = "";          // boneco que está (ou estava) na caixa
uint32_t posicaoPausa = 0;     // onde parou, para continuar
uint32_t ultimoVisto = 0;      // última vez que o leitor viu o boneco
uint32_t erroAte = 0;
const uint32_t TEMPO_SAIU = 900; // ms sem ver o boneco = foi retirado

// ---------- LEDs ----------
// Sempre âmbar, como luz de vela. k vai de 0 (apagado) a 1 (aceso).
uint32_t ambar(Adafruit_NeoPixel& fx, float k) {
  if (k < 0) k = 0; if (k > 1) k = 1;
  return fx.Color(255 * k, 105 * k, 8 * k);
}

void pintar(float anel, float baixo) {
  for (int i = 0; i < LED_QTD; i++) leds.setPixelColor(i, ambar(leds, anel));
  for (int i = 0; i < FITA_QTD; i++) fita.setPixelColor(i, ambar(fita, baixo));
  leds.show(); fita.show();
}

void animarLeds() {
  static uint32_t t0 = 0;
  uint32_t t = millis();
  if (t - t0 < 30) return;
  t0 = t;
  // Fita de baixo: nasce em 1,5 s quando a caixa liga e fica acesa enquanto estiver ligada.
  float baixo = LUZ_BAIXO * min(1.0f, t / 1500.0f);
  switch (modo) {
    case OCIOSO: pintar(0, baixo); break;              // sem boneco: só a luz de baixo
    case TOCANDO: {
      // Anel de cima nasce devagar (1,5 s) e respira de leve até a história acabar.
      float nascer = min(1.0f, (t - acendeuEm) / 1500.0f);
      float respira = 0.75 + 0.25 * (sin(t / 1200.0) + 1) / 2;
      pintar(nascer * respira, baixo);
      break;
    }
    case PAUSADO: pintar(0.15, baixo); break;          // boneco saiu: anel no mínimo
    case FIM: {                                        // história acabou: anel apaga em 4 s
      float k = 1.0 - min(1.0f, (t - fimEm) / 4000.0f);
      pintar(0.7 * k, baixo);
      break;
    }
    case BAIXANDO: {                                   // anel gira em âmbar
      int p = (t / 80) % LED_QTD;
      for (int i = 0; i < LED_QTD; i++) leds.setPixelColor(i, ambar(leds, i == p ? 0.8 : 0.08));
      for (int i = 0; i < FITA_QTD; i++) fita.setPixelColor(i, ambar(fita, baixo));
      leds.show(); fita.show();
      break;
    }
    case ERRO: { float k = ((t / 300) % 2) ? 0.6 : 0; pintar(k, baixo); break; } // anel pisca em âmbar
  }
}

// ---------- Áudio ----------
void tocarSistema(const char* nome) {           // avisos falados: /sistema/<nome>.mp3
  String p = String("/sistema/") + nome + ".mp3";
  if (SD.exists(p)) audio.connecttoFS(SD, p.c_str());
}

void esperarAudioTerminar(uint32_t limite = 15000) {
  uint32_t t = millis();
  while (audio.isRunning() && millis() - t < limite) { audio.loop(); animarLeds(); delay(1); }
}

String caminhoHistoria(const String& uid) { return "/historias/" + uid + ".mp3"; }

// ---------- NFC ----------
// Devolve o UID em hexadecimal se houver um boneco sobre a caixa; "" se não houver.
// WakeupA acorda também etiquetas que já foram lidas, então serve para saber se o boneco continua lá.
String lerBoneco() {
  byte atqa[2]; byte tam = sizeof(atqa);
  if (nfc.PICC_WakeupA(atqa, &tam) != MFRC522::STATUS_OK) return "";
  if (!nfc.PICC_ReadCardSerial()) return "";
  String uid = "";
  for (byte i = 0; i < nfc.uid.size; i++) {
    if (nfc.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(nfc.uid.uidByte[i], HEX);
  }
  nfc.PICC_HaltA();
  uid.toUpperCase();
  return uid;
}

// ---------- Wi-Fi ----------
// Só pede configuração quando precisa baixar um boneco novo.
bool garantirInternet() {
  if (WiFi.status() == WL_CONNECTED) return true;
  WiFi.mode(WIFI_STA);
  WiFi.begin();                                   // usa a rede já salva, se houver
  uint32_t t = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t < 8000) { animarLeds(); delay(50); }
  if (WiFi.status() == WL_CONNECTED) return true;

  // Sem rede salva (ou fora do alcance): a caixa fala e abre a rede GBM-Caixa.
  // O adulto lê o QR embaixo da caixa (WIFI:S:GBM-Caixa;T:nopass;;), o celular abre a página e escolhe a rede da casa.
  tocarSistema("configurar");
  esperarAudioTerminar();
  WiFiManager wm;
  wm.setConfigPortalTimeout(180);
  wm.setTitle("Caixa GBM");
  return wm.startConfigPortal(REDE_CAIXA);
}

// ---------- API ----------
// POST /ativar: troca série + código pelo token da caixa e guarda na memória interna.
bool ativar() {
  WiFiClientSecure cliente; cliente.setInsecure();   // protótipo: no produto, validar o certificado
  HTTPClient http;
  http.setConnectTimeout(5000); http.setTimeout(10000);
  if (!http.begin(cliente, String(API_BASE) + "/ativar")) return false;
  http.addHeader("Content-Type", "application/json");
  JsonDocument pedido;
  pedido["serie"] = SERIE; pedido["codigo"] = CODIGO; pedido["firmware"] = FIRMWARE;
  String corpo; serializeJson(pedido, corpo);
  int codigo = http.POST(corpo);
  String resp = http.getString();
  http.end();
  Serial.printf("Ativar: %d %s\n", codigo, codigo == 200 ? "" : resp.c_str());
  if (codigo != 200) return false;
  JsonDocument r;
  if (deserializeJson(r, resp)) return false;
  prefs.putString("token", r["token"].as<String>());
  return true;
}

// GET /etiquetas/{uid}: pergunta ao servidor que áudio a etiqueta toca.
// Devolve o código HTTP; em 200 preenche url, sha256 e bytes. Token vencido: ativa de novo uma vez.
int consultarEtiqueta(const String& uid, String& url, String& sha, long& bytes) {
  for (int tentativa = 0; tentativa < 2; tentativa++) {
    String token = prefs.getString("token", "");
    if (token == "" && !ativar()) return -20;
    token = prefs.getString("token", "");
    WiFiClientSecure cliente; cliente.setInsecure();
    HTTPClient http;
    http.setConnectTimeout(5000); http.setTimeout(10000);
    if (!http.begin(cliente, String(API_BASE) + "/etiquetas/" + uid)) return -1;
    http.addHeader("Authorization", "Bearer " + token);
    http.addHeader("X-Firmware", FIRMWARE);
    int codigo = http.GET();
    String resp = http.getString();
    http.end();
    Serial.printf("Etiqueta %s: %d\n", uid.c_str(), codigo);
    if (codigo == 401) { prefs.remove("token"); continue; }   // token trocado ou revogado: ativa de novo
    if (codigo != 200) return codigo;
    JsonDocument r;
    if (deserializeJson(r, resp)) return -2;
    url = r["audio"]["url"].as<String>();
    sha = r["audio"]["sha256"].as<String>();
    bytes = r["audio"]["bytes"].as<long>();
    if (r["demo"].as<bool>()) Serial.println("(etiqueta sem cadastro: tocando o áudio de demonstração)");
    return 200;
  }
  return 401;
}

// SHA-256 de um arquivo do cartão, em hexadecimal minúsculo.
String sha256Arquivo(const char* caminho) {
  File f = SD.open(caminho, FILE_READ);
  if (!f) return "";
  mbedtls_sha256_context ctx;
  mbedtls_sha256_init(&ctx);
  mbedtls_sha256_starts(&ctx, 0);
  uint8_t buf[2048];
  while (f.available()) {
    int n = f.read(buf, sizeof(buf));
    mbedtls_sha256_update(&ctx, buf, n);
  }
  f.close();
  uint8_t h[32];
  mbedtls_sha256_finish(&ctx, h);
  mbedtls_sha256_free(&ctx);
  char hex[65];
  for (int i = 0; i < 32; i++) sprintf(hex + i * 2, "%02x", h[i]);
  return String(hex);
}

// Consulta a API, baixa o MP3 para o cartão e confere o sha256. 404 = boneco não cadastrado.
int baixarHistoria(const String& uid) {
  String url, sha; long esperado = 0;
  int codigo = consultarEtiqueta(uid, url, sha, esperado);
  if (codigo != 200) return codigo;

  WiFiClientSecure cliente; cliente.setInsecure();
  HTTPClient http;
  http.setConnectTimeout(5000); http.setTimeout(30000);
  http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  if (!http.begin(cliente, url)) return -1;
  codigo = http.GET();
  if (codigo != 200) { http.end(); return codigo; }

  const char* tmp = "/historias/baixando.tmp";
  SD.remove(tmp);
  File f = SD.open(tmp, FILE_WRITE);
  if (!f) { http.end(); return -2; }
  int gravados = http.writeToStream(&f);
  f.close();
  http.end();
  if (gravados <= 0 || (esperado > 0 && gravados != esperado)) { SD.remove(tmp); return -3; }
  if (sha.length() && sha256Arquivo(tmp) != sha) { Serial.println("sha256 não confere"); SD.remove(tmp); return -4; }
  SD.remove(caminhoHistoria(uid));
  SD.rename(tmp, caminhoHistoria(uid));
  return 200;
}

// ---------- Boneco chegou / saiu ----------
void bonecoChegou(const String& uid) {
  Serial.printf("Boneco: %s\n", uid.c_str());

  // Mesmo boneco que saiu há pouco: continua de onde parou.
  if (uid == uidAtual && modo == PAUSADO) {
    audio.connecttoFS(SD, caminhoHistoria(uid).c_str(), posicaoPausa);
    acendeuEm = millis() - 1500;                  // volta acesa, sem nascer de novo
    modo = TOCANDO;
    return;
  }

  uidAtual = uid;
  posicaoPausa = 0;
  String caminho = caminhoHistoria(uid);

  if (!SD.exists(caminho)) {
    // Boneco novo: baixa uma vez e guarda.
    tocarSistema("baixando");
    esperarAudioTerminar();
    modo = BAIXANDO;
    int r = garantirInternet() ? baixarHistoria(uid) : -10;
    if (r != 200) {
      Serial.printf("Falhou ao baixar (%d)\n", r);
      tocarSistema(r == 404 ? "desconhecido" : "erro");
      modo = ERRO; erroAte = millis() + 4000;
      return;
    }
  }
  // Reconheceu: a luz nasce e toca o som curto antes da história (/sistema/reconheceu.mp3).
  acendeuEm = millis();
  modo = TOCANDO;
  tocarSistema("reconheceu");
  esperarAudioTerminar(3000);
  audio.connecttoFS(SD, caminho.c_str());
}

void bonecoSaiu() {
  if (modo == TOCANDO) {
    posicaoPausa = audio.getFilePos();
    audio.stopSong();
    modo = PAUSADO;
  }
}

// ---------- Setup ----------
void setup() {
  Serial.begin(115200);
  pinMode(BOTAO_PIN, INPUT_PULLUP);
  pinMode(VOL_MENOS, INPUT_PULLUP);
  pinMode(VOL_MAIS, INPUT_PULLUP);
  leds.begin(); leds.setBrightness(BRILHO);
  fita.begin(); fita.setBrightness(BRILHO);
  pintar(0, 0);

  sdSPI.begin(SD_SCK, SD_MISO, SD_MOSI, SD_CS);
  if (!SD.begin(SD_CS, sdSPI)) {
    Serial.println("Cartão SD não encontrado");
    modo = ERRO; erroAte = UINT32_MAX;
  }
  SD.mkdir("/historias");
  prefs.begin("caixa", false);

  SPI.begin(NFC_SCK, NFC_MISO, NFC_MOSI, NFC_SS);
  nfc.PCD_Init();
  nfc.PCD_SetAntennaGain(nfc.RxGain_max);         // alcance melhor através da tampa de plástico

  audio.setPinout(I2S_BCLK, I2S_LRC, I2S_DOUT);
  audio.setVolume(volume);

  WiFi.mode(WIFI_STA);
  WiFi.begin();                                   // conecta em segundo plano se já houver rede salva

  tocarSistema("ola");
}

// ---------- Loop ----------
void loop() {
  audio.loop();
  animarLeds();

  // Volume pelas bochechas: um toque muda um passo; segurando, muda a cada 250 ms.
  static uint32_t tVol = 0;
  bool menos = digitalRead(VOL_MENOS) == LOW, mais = digitalRead(VOL_MAIS) == LOW;
  if ((menos || mais) && millis() - tVol > 250) {
    tVol = millis();
    volume = constrain(volume + (mais ? 1 : -1), 0, VOL_MAX);
    audio.setVolume(volume);
  } else if (!menos && !mais) tVol = 0;

  // Botão BOOT por 5 s: esquece o Wi-Fi (útil na apresentação)
  static uint32_t tBotao = 0;
  if (digitalRead(BOTAO_PIN) == LOW) {
    if (!tBotao) tBotao = millis();
    if (millis() - tBotao > 5000) { WiFiManager wm; wm.resetSettings();
      for (int i = 0; i < 3; i++) { pintar(0.8, 0.8); delay(200); pintar(0, 0); delay(200); }  // três piscadas
      ESP.restart(); }
  } else tBotao = 0;

  if (modo == ERRO && millis() > erroAte) { modo = FIM; fimEm = millis() - 4000; }   // não tenta de novo até o boneco sair

  // Lê o leitor a cada 150 ms
  static uint32_t tNfc = 0;
  if (millis() - tNfc < 150) return;
  tNfc = millis();

  String uid = lerBoneco();
  if (uid.length()) {
    ultimoVisto = millis();
    bool trocou = uid != uidAtual;
    if (trocou || modo == PAUSADO || modo == OCIOSO) {
      if (trocou && modo == TOCANDO) audio.stopSong();
      if (modo != ERRO) bonecoChegou(uid);
    }
  } else if (millis() - ultimoVisto > TEMPO_SAIU) {
    if (modo == TOCANDO) bonecoSaiu();
    else if (modo == FIM) { modo = OCIOSO; uidAtual = ""; }   // tirou o boneco depois do fim: pronto para recomeçar
  }

  // História terminou com o boneco ainda na caixa: não repete. Tirar e pôr de novo recomeça.
  if (modo == TOCANDO && !audio.isRunning()) { modo = FIM; fimEm = millis(); }
}
