require "net/http"

# Custo de infraestrutura do mês, para o painel do admin.
#
# DigitalOcean (API e banco): valor real da cobrança. No mês corrente, o gasto até agora
# (/v2/customers/my/balance) e o ritmo mensal dos recursos que estão ligados; em meses passados, a fatura.
# Token: DO_BILLING_TOKEN, só leitura (billing, app e database).
#
# Cloudflare (site e arquivos): a Cloudflare não tem API de gasto do mês. O custo é estimado a partir
# do uso (Analytics GraphQL) contra a franquia grátis e o preço publicado do R2. As Pages Functions
# no plano grátis não cobram: acima do limite diário elas param de responder, por isso mostramos o uso.
# Token: CF_ANALYTICS_TOKEN (Account Analytics: Read) e CF_ACCOUNT_ID.
#
# Valores em dólar. Cada provedor responde separado: se um falhar, o outro aparece igual.
class CustosInfra
  # Preços do R2 (classe Standard) e franquia grátis mensal, conferidos em dez/2026.
  R2 = { gb_mes: 0.015, gratis_gb: 10, classe_a_milhao: 4.50, gratis_a: 1_000_000, classe_b_milhao: 0.36, gratis_b: 10_000_000 }.freeze
  FUNCOES_GRATIS_DIA = 100_000
  # Operações classe A do R2 (escrita e listagem); o resto, menos exclusões, é classe B.
  CLASSE_A = %w[ListBuckets PutBucket ListObjects ListObjectsV2 PutObject CopyObject CompleteMultipartUpload CreateMultipartUpload
                UploadPart UploadPartCopy ListMultipartUploads ListParts PutBucketEncryption PutBucketCors PutBucketLifecycleConfiguration
                LifecycleStorageTierTransition PutBucketTagging].freeze
  GRATIS = %w[DeleteObject DeleteObjects DeleteBucket AbortMultipartUpload].freeze
  HORAS_MES = 730.0

  def initialize(mes = nil)
    hoje = Time.current.to_date
    @inicio = (Date.strptime(mes.to_s, "%Y-%m") rescue hoje.beginning_of_month)
    @fim = @inicio.end_of_month
    @atual = @inicio == hoje.beginning_of_month
    @ate = @atual ? hoje : @fim
  end

  def to_h
    chave = ["custos-infra", @inicio.to_s, @atual ? Time.current.strftime("%Y%m%d%H") : "fechado"]
    guardado = Rails.cache.read(chave)
    return guardado if guardado
    d = digitalocean
    c = cloudflare
    total = [d[:valor], c[:valor]].compact.sum.round(2)
    previsto = [d[:previsto] || d[:valor], c[:previsto] || c[:valor]].compact.sum.round(2)
    r = { mes: @inicio.strftime("%Y-%m"), atual: @atual, total: total, previsto: (@atual ? previsto : total), moeda: "USD",
          digitalocean: d, cloudflare: c, atualizado_em: Time.current.iso8601 }
    # Só guarda quando os dois provedores responderam; com erro, a próxima abertura tenta de novo.
    Rails.cache.write(chave, r, expires_in: 1.hour) unless d[:erro] || c[:erro]
    r
  end

  private

  # ---------- DigitalOcean ----------
  def digitalocean
    token = ENV["DO_BILLING_TOKEN"].presence
    return { configurado: false } unless token
    if @atual
      saldo = do_get(token, "/v2/customers/my/balance")
      valor = saldo["month_to_date_usage"].to_f
      recursos = do_recursos(token)
      ritmo = recursos.sum { |r| r[:mensal] }
      restante_h = (@fim.end_of_day - Time.current) / 3600.0
      # A cobrança da DigitalOcean chega com atraso de horas: o consumido até agora é o maior entre
      # o que ela já cobrou e o que os recursos ligados gastaram desde que entraram no ar neste mês.
      gasto = recursos.sum do |r|
        desde = [(Time.zone.parse(r[:desde].to_s) rescue nil) || @inicio.beginning_of_day, @inicio.beginning_of_day].max
        r[:mensal] / HORAS_MES * [(Time.current - desde) / 3600.0, 0].max
      end
      recursos.each { |r| r.delete(:desde) }
      { configurado: true, valor: [valor, gasto].max.round(2), cobrado: valor.round(2), previsto: ([valor, gasto].max + ritmo / HORAS_MES * restante_h).round(2),
        ritmo_mensal: ritmo.round(2), recursos: recursos, fonte: "preço dos recursos ligados; a cobrança da DigitalOcean chega com algumas horas de atraso" }
    else
      fatura = do_get(token, "/v2/customers/my/invoices?per_page=50")["invoices"].to_a
                 .find { |f| f["invoice_period"] == @inicio.strftime("%Y-%m") }
      { configurado: true, valor: fatura ? fatura["amount"].to_f.round(2) : 0.0, fonte: fatura ? "fatura do mês" : "sem fatura neste mês" }
    end
  rescue StandardError => e
    Rails.logger.warn("[custos] DigitalOcean: #{e.class}: #{e.message}")
    { configurado: true, erro: "não foi possível ler a cobrança da DigitalOcean agora", detalhe: e.message.first(300) }
  end

  # Recursos ligados e o preço mensal de cada um (base do ritmo e da previsão do mês).
  def do_recursos(token)
    lista = []
    do_get(token, "/v2/apps")["apps"].to_a.each do |app|
      app.dig("spec", "services").to_a.each do |s|
        slug = s["instance_size_slug"]
        preco = do_get(token, "/v2/apps/tiers/instance_sizes/#{slug}").dig("instance_size", "usd_per_month").to_f rescue 0.0
        lista << { nome: "#{app.dig('spec', 'name')} (#{s['name']})", tipo: "App Platform", mensal: preco * (s["instance_count"] || 1), desde: app["created_at"] }
      end
    end
    do_get(token, "/v2/databases")["databases"].to_a.each do |db|
      lista << { nome: db["name"], tipo: "Banco gerenciado", mensal: preco_banco(token, db), desde: db["created_at"] }
    end
    lista
  end

  # A API da DigitalOcean não devolve o preço do banco gerenciado: tabela por tamanho (Postgres, 1 nó),
  # conferida no painel em dez/2026. Tamanho fora da tabela aparece como preço desconhecido (0).
  PRECO_BANCO = { "db-s-1vcpu-1gb" => 15.15 }.freeze

  def preco_banco(_token, db) = PRECO_BANCO.fetch(db["size"], 0.0) * [db["num_nodes"].to_i, 1].max

  def do_get(token, caminho)
    uri = URI("https://api.digitalocean.com#{caminho}")
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 5, read_timeout: 10) do |h|
      h.get(uri.request_uri, "Authorization" => "Bearer #{token}", "Accept" => "application/json")
    end
    raise "DigitalOcean respondeu #{res.code} em #{caminho}" unless res.is_a?(Net::HTTPSuccess)
    JSON.parse(res.body)
  end

  # ---------- Cloudflare ----------
  def cloudflare
    token = ENV["CF_ANALYTICS_TOKEN"].presence
    conta = ENV["CF_ACCOUNT_ID"].presence
    return { configurado: false } unless token && conta
    d = cf_graphql(token, conta)
    acc = d.dig("data", "viewer", "accounts").to_a.first.to_h

    # Armazenamento: o último dia de cada bucket, somado.
    por_bucket = {}
    acc["r2StorageAdaptiveGroups"].to_a.each do |g|
      b = g.dig("dimensions", "bucketName")
      dia = g.dig("dimensions", "date").to_s
      por_bucket[b] = [dia, g.dig("max", "payloadSize").to_i + g.dig("max", "metadataSize").to_i] if por_bucket[b].nil? || dia > por_bucket[b][0]
    end
    gb = por_bucket.values.sum { |_, bytes| bytes } / 1_000_000_000.0

    a = 0
    b = 0
    acc["r2OperationsAdaptiveGroups"].to_a.each do |g|
      tipo = g.dig("dimensions", "actionType").to_s
      n = g.dig("sum", "requests").to_i
      next if GRATIS.include?(tipo)
      CLASSE_A.include?(tipo) ? a += n : b += n
    end

    dias = acc["pagesFunctionsInvocationsAdaptiveGroups"].to_a.group_by { |g| g.dig("dimensions", "date") }
                                                         .transform_values { |gs| gs.sum { |g| g.dig("sum", "requests").to_i } }
    pico = dias.values.max.to_i

    custo_gb = [gb - R2[:gratis_gb], 0].max * R2[:gb_mes]
    custo_a = [a - R2[:gratis_a], 0].max / 1_000_000.0 * R2[:classe_a_milhao]
    custo_b = [b - R2[:gratis_b], 0].max / 1_000_000.0 * R2[:classe_b_milhao]
    valor = (custo_gb + custo_a + custo_b).round(2)

    # Previsão: as operações seguem o ritmo do mês até hoje; o armazenamento já é mensal.
    fator = @atual ? (@fim.day.to_f / [@ate.day, 1].max) : 1.0
    prev_a = [a * fator - R2[:gratis_a], 0].max / 1_000_000.0 * R2[:classe_a_milhao]
    prev_b = [b * fator - R2[:gratis_b], 0].max / 1_000_000.0 * R2[:classe_b_milhao]

    { configurado: true, valor: valor, previsto: (custo_gb + prev_a + prev_b).round(2), estimado: true,
      fonte: "estimativa pelo uso e pelos preços do R2",
      r2: { armazenamento_gb: gb.round(3), franquia_gb: R2[:gratis_gb],
            classe_a: a, franquia_a: R2[:gratis_a], classe_b: b, franquia_b: R2[:gratis_b] },
      funcoes: { pico_dia: pico, limite_dia: FUNCOES_GRATIS_DIA, total_mes: dias.values.sum }, avisos: @avisos.presence }.compact
  rescue StandardError => e
    Rails.logger.warn("[custos] Cloudflare: #{e.class}: #{e.message}")
    { configurado: true, erro: "não foi possível ler o uso da Cloudflare agora", detalhe: e.message.first(300) }
  end

  CONSULTAS = {
    "r2StorageAdaptiveGroups" => "r2StorageAdaptiveGroups(limit: 1000, filter: { date_geq: $ini, date_leq: $fim }) { max { payloadSize metadataSize } dimensions { date bucketName } }",
    "r2OperationsAdaptiveGroups" => "r2OperationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: $tini, datetime_leq: $tfim }) { sum { requests } dimensions { actionType } }",
    "pagesFunctionsInvocationsAdaptiveGroups" => "pagesFunctionsInvocationsAdaptiveGroups(limit: 1000, filter: { date_geq: $ini, date_leq: $fim }) { sum { requests } dimensions { date } }"
  }.freeze

  # Uma consulta por conjunto de dados: se a Cloudflare recusar um, os outros continuam valendo.
  def cf_graphql(token, conta)
    vars = { conta: conta, ini: @inicio.to_s, fim: @ate.to_s,
             tini: @inicio.beginning_of_day.utc.iso8601, tfim: (@atual ? Time.current : @fim.end_of_day).utc.iso8601 }
    acc = {}
    @avisos = []
    CONSULTAS.each do |nome, campo|
      query = "query($conta: String!, $ini: Date!, $fim: Date!, $tini: Time!, $tfim: Time!) { viewer { accounts(filter: { accountTag: $conta }) { #{campo} } } }"
      codigo, corpo = cf_post(token, { query: query, variables: vars })
      dados = corpo.dig("data", "viewer", "accounts").to_a.first.to_h[nome]
      if dados.nil?
        msg = corpo["errors"].to_a.map { |e| e["message"] }.join("; ").presence || "HTTP #{codigo}"
        @avisos << "#{nome}: #{msg}"
        Rails.logger.warn("[custos] Cloudflare #{nome}: #{msg}")
      end
      acc[nome] = dados.to_a
    end
    raise "Cloudflare não devolveu nenhum dado (#{@avisos.join(' | ')})" if acc.values.all?(&:empty?) && @avisos.size == CONSULTAS.size
    { "data" => { "viewer" => { "accounts" => [acc] } } }
  end

  def cf_post(token, corpo)
    uri = URI("https://api.cloudflare.com/client/v4/graphql")
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 5, read_timeout: 15) do |h|
      h.post(uri.path, corpo.to_json, "Authorization" => "Bearer #{token}", "Content-Type" => "application/json")
    end
    [res.code, (JSON.parse(res.body) rescue {})]
  end
end
