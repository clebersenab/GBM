require "net/http"

# Confere o "credential" (ID token) que o botão do Google entrega ao navegador.
# Usa o endpoint oficial de verificação do Google e exige que o token seja para o nosso client id.
class GoogleToken
  Erro = Class.new(StandardError)

  def self.client_id = ENV["GOOGLE_CLIENT_ID"].presence

  def self.verificar(credential)
    raise Erro, "entrar com o Google ainda não está configurado" unless client_id
    raise Erro, "token do Google ausente" if credential.blank?
    uri = URI("https://oauth2.googleapis.com/tokeninfo")
    uri.query = URI.encode_www_form(id_token: credential)
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 5, read_timeout: 8) { |h| h.get(uri.request_uri) }
    raise Erro, "o Google não confirmou o login" unless res.is_a?(Net::HTTPSuccess)
    d = JSON.parse(res.body)
    raise Erro, "login do Google para outro aplicativo" unless d["aud"] == client_id
    raise Erro, "o Google não confirmou o login" unless %w[accounts.google.com https://accounts.google.com].include?(d["iss"])
    raise Erro, "o e-mail do Google não está verificado" unless d["email_verified"].to_s == "true"
    { sub: d["sub"], email: d["email"].to_s.downcase, nome: d["name"].presence || [d["given_name"], d["family_name"]].compact.join(" ").presence }
  rescue JSON::ParserError, SocketError, Net::OpenTimeout, Net::ReadTimeout
    raise Erro, "não foi possível falar com o Google agora; tente de novo"
  end
end
