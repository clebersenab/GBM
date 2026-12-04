# Imagens enviadas pelo cadastro (capas e ilustrações).
# O navegador já envia em WebP redimensionado; aqui só conferimos tipo e tamanho.
# O arquivo fica no banco e, com o R2 configurado, também no Cloudflare R2 (r2_key); quando há cópia
# conferida no R2, GET /images/:id redireciona para lá e o banco não transfere o arquivo.
class StoredImage < ApplicationRecord
  TYPES = %w[image/webp image/jpeg image/png].freeze
  MAX_BYTES = 2_500_000

  belongs_to :account, optional: true

  validates :content_type, inclusion: { in: TYPES, message: "precisa ser WebP, JPEG ou PNG" }
  validates :byte_size, numericality: { less_than_or_equal_to: MAX_BYTES, message: "passa de 2,5 MB" }

  def self.from_upload(file, account)
    data = file.read
    create!(account: account, content_type: file.content_type.to_s, data: data, byte_size: data.bytesize,
            width: nil, height: nil)
  end

  EXT = { "image/webp" => "webp", "image/jpeg" => "jpg", "image/png" => "png" }.freeze

  # Imagem nova já vai para o R2. Se o envio falhar, ela continua sendo servida do banco
  # e entra na próxima migração.
  after_create_commit :copiar_para_r2

  def chave_r2 = "imagens/#{id}.#{EXT.fetch(content_type, 'bin')}"

  # Copia o arquivo para o R2 e só marca r2_key depois de conferir o tamanho lá.
  # Recebe os bytes (a imagem recém-criada já os tem); senão lê do banco uma vez.
  def enviar_para_r2!(dados = nil)
    dados ||= StoredImage.com_arquivo.where(id: id).pick(:data)
    R2.enviar(chave_r2, dados, content_type)
    raise "tamanho diferente no R2 (#{R2.tamanho(chave_r2).inspect} x #{dados.bytesize})" unless R2.tamanho(chave_r2) == dados.bytesize
    update_column(:r2_key, chave_r2)
    dados.bytesize
  end

  def url(base) = StoredImage.url_de(id, base)
  def self.url_de(id, base) = id && "#{base}/images/#{id}"

  # Rede de segurança: consultas comuns nunca trazem a coluna data (o arquivo).
  # Só GET /images/:id lê o arquivo, com StoredImage.com_arquivo.
  default_scope { select(column_names - %w[data]) }
  def self.com_arquivo = unscoped

  private

  def copiar_para_r2
    return unless R2.configurado?
    enviar_para_r2!(data)
  rescue StandardError => e
    Rails.logger.warn("[r2] imagem #{id} não foi para o R2: #{e.class}: #{e.message}")
  end
end
