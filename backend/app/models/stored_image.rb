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

  LADOS = %w[base topo esq dir].freeze

  # Área protegida: quatro frações entre 0 e 1, com x0 < x1 e y0 < y1.
  def self.protegida_valida(v)
    return nil if v.blank?
    a = Array(v).map { |n| Float(n) }
    raise ArgumentError, "protegida precisa de 4 números" unless a.size == 4
    raise ArgumentError, "protegida fora de 0..1" unless a.all? { |n| n.between?(0, 1) } && a[0] < a[1] && a[2] < a[3]
    a.map { |n| n.round(3) }
  end

  # Análise: cores por lado (texto hsl/hex curto) e movimento por faixa (até 20 números).
  def self.analise_valida(v)
    return nil if v.blank?
    h = v.respond_to?(:to_unsafe_h) ? v.to_unsafe_h : v.to_h
    cores = (h["cores"] || h[:cores] || {}).to_h.slice(*LADOS, *LADOS.map(&:to_sym)).transform_keys(&:to_s)
    cores.each_value { |c| raise ArgumentError, "cor inválida" unless c.to_s.match?(/\A(hsl\(\d{1,3} \d{1,3}% \d{1,3}%\)|#[0-9a-f]{6})\z/i) }
    mov = ->(k) { Array(h[k] || h[k.to_sym]).first(20).map { |n| Float(n).round(1) } }
    { "cores" => cores, "mov_y" => mov.("mov_y"), "mov_x" => mov.("mov_x") }
  end

  # O que o leitor recebe por página (nil quando a imagem ainda não foi analisada).
  def self.layout_por_id(ids)
    ids = ids.compact.uniq
    return {} if ids.empty?
    where(id: ids).pluck(:id, :protegida, :analise).to_h { |id, pr, an| [id, { protegida: pr, analise: an }] }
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
