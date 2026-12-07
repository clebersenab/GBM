require "aws-sdk-s3"

# Cloudflare R2 (compatível com S3): onde ficam os arquivos das imagens, para o banco (Neon) não
# transferir uma ilustração a cada visita. As credenciais ficam só nas variáveis do Render.
module R2
  VARS = %w[R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET R2_PUBLIC_URL].freeze
  CACHE = "public, max-age=31536000, immutable".freeze

  module_function

  def configurado? = VARS.all? { |v| ENV[v].present? }

  # Plano de volta: R2_SERVIR=0 no Render faz todas as imagens voltarem a sair do banco
  # (o arquivo continua guardado lá até a limpeza final).
  # Para SERVIR basta o endereço público (a cópia local de produção não tem as chaves, mas lê do R2);
  # para ENVIAR é preciso tudo (configurado?).
  def servir? = ENV["R2_PUBLIC_URL"].present? && ENV["R2_SERVIR"] != "0"

  def cliente
    @cliente ||= Aws::S3::Client.new(
      region: "auto",
      endpoint: "https://#{ENV.fetch('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com",
      access_key_id: ENV.fetch("R2_ACCESS_KEY_ID"),
      secret_access_key: ENV.fetch("R2_SECRET_ACCESS_KEY"),
      request_checksum_calculation: "when_required",
      response_checksum_validation: "when_required"
    )
  end

  def bucket = ENV.fetch("R2_BUCKET")
  def url(chave) = "#{ENV.fetch('R2_PUBLIC_URL').chomp('/')}/#{chave}"

  def enviar(chave, dados, tipo)
    cliente.put_object(bucket: bucket, key: chave, body: dados, content_type: tipo, cache_control: CACHE)
  end

  # Tamanho do arquivo guardado no R2 (nil se não existir).
  def tamanho(chave)
    cliente.head_object(bucket: bucket, key: chave).content_length
  rescue Aws::S3::Errors::NotFound, Aws::S3::Errors::NoSuchKey
    nil
  end

  def apagar(chave) = cliente.delete_object(bucket: bucket, key: chave)
end
