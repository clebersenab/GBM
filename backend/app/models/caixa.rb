# Caixa de áudio do GBM. Ativa com número de série + código de ativação e recebe um token só dela.
class Caixa < ApplicationRecord
  self.table_name = "caixas"
  has_many :eventos, class_name: "CaixaEvento", dependent: :delete_all

  def self.digest(texto) = Digest::SHA256.hexdigest(texto.to_s)

  def self.por_token(token)
    return nil if token.blank?
    find_by(token_digest: digest(token), bloqueada: false)
  end

  def codigo_confere?(codigo)
    ActiveSupport::SecurityUtils.secure_compare(codigo_digest, self.class.digest(codigo.to_s.strip.upcase))
  end

  # Gera um token novo (o antigo deixa de valer) e devolve o texto, que só aparece nesta resposta.
  def gerar_token!
    token = "cx_#{SecureRandom.hex(24)}"
    update!(token_digest: self.class.digest(token))
    token
  end

  def contato!(firmware = nil)
    attrs = { ultimo_contato_em: Time.current }
    attrs[:firmware] = firmware if firmware.present?
    update_columns(attrs)
  end
end
