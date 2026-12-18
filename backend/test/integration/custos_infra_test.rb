require "test_helper"

# Custo de infraestrutura: DigitalOcean pela cobrança, Cloudflare estimada pelo uso contra a franquia.
class CustosInfraTest < ActionDispatch::IntegrationTest
  # Respostas falsas dos dois provedores, sem rede.
  class Falso < CustosInfra
    attr_accessor :do_respostas, :cf_respostas

    def do_get(_token, caminho)
      do_respostas.each { |prefixo, corpo| return corpo if caminho.start_with?(prefixo) }
      raise "sem resposta para #{caminho}"
    end

    def cf_post(_token, corpo)
      nome = cf_respostas.keys.find { |k| corpo[:query].include?(k) }
      ["200", { "data" => { "viewer" => { "accounts" => [{ nome => cf_respostas[nome] }] } } }]
    end
  end

  setup do
    ENV["DO_BILLING_TOKEN"] = "x"
    ENV["CF_ANALYTICS_TOKEN"] = "y"
    ENV["CF_ACCOUNT_ID"] = "z"
    Rails.cache.clear
  end

  teardown { %w[DO_BILLING_TOKEN CF_ANALYTICS_TOKEN CF_ACCOUNT_ID].each { |k| ENV.delete(k) } }

  def falso
    f = Falso.new
    f.do_respostas = {
      "/v2/customers/my/balance" => { "month_to_date_usage" => "9.87" },
      "/v2/apps/tiers" => { "instance_size" => { "usd_per_month" => "12.00" } },
      "/v2/apps" => { "apps" => [{ "created_at" => Time.current.iso8601, "spec" => { "name" => "gbm-api", "services" => [{ "name" => "api", "instance_size_slug" => "apps-s-1vcpu-1gb", "instance_count" => 1 }] } }] },
      "/v2/databases/options" => { "options" => { "pg" => { "layouts" => [{ "num_nodes" => 1, "sizes" => [{ "slug" => "db-s-1vcpu-1gb", "price_monthly" => 15.15 }] }] } } },
      "/v2/databases" => { "databases" => [{ "created_at" => Time.current.iso8601, "name" => "gbm-db", "engine" => "pg", "num_nodes" => 1, "size" => "db-s-1vcpu-1gb" }] }
    }
    f.cf_respostas = {
      "r2StorageAdaptiveGroups" => [{ "max" => { "payloadSize" => 12_000_000_000, "metadataSize" => 0 }, "dimensions" => { "date" => Date.current.to_s, "bucketName" => "gbm" } }],
      "r2OperationsAdaptiveGroups" => [{ "sum" => { "requests" => 2_000_000 }, "dimensions" => { "actionType" => "PutObject" } },
                                       { "sum" => { "requests" => 500 }, "dimensions" => { "actionType" => "GetObject" } },
                                       { "sum" => { "requests" => 9 }, "dimensions" => { "actionType" => "DeleteObject" } }],
      "pagesFunctionsInvocationsAdaptiveGroups" => [{ "sum" => { "requests" => 300 }, "dimensions" => { "date" => Date.current.to_s } }]
    }
    f
  end

  test "soma DigitalOcean real e Cloudflare estimada" do
    r = falso.to_h
    assert_equal 9.87, r[:digitalocean][:valor]
    assert_equal 27.15, r[:digitalocean][:ritmo_mensal]
    # 2 GB acima da franquia (0,03) + 1 milhão de operações classe A acima da franquia (4,50)
    assert_equal 4.53, r[:cloudflare][:valor]
    assert_equal 500, r[:cloudflare][:r2][:classe_b]
    assert_equal 300, r[:cloudflare][:funcoes][:pico_dia]
    assert_equal 14.4, r[:total]
    assert_operator r[:previsto], :>=, r[:total]
  end

  test "a cobrança atrasada não zera o gasto do mês" do
    f = falso
    f.do_respostas["/v2/customers/my/balance"] = { "month_to_date_usage" => "0.00" }
    f.do_respostas["/v2/apps"]["apps"][0]["created_at"] = 2.hours.ago.iso8601
    r = f.to_h
    assert_in_delta 12.0 / 730 * 2, r[:digitalocean][:valor], 0.01
    assert_equal 0.0, r[:digitalocean][:cobrado]
  end

  test "um provedor com erro não derruba o outro" do
    f = falso
    f.do_respostas = {}
    r = f.to_h
    assert r[:digitalocean][:erro]
    assert_equal 4.53, r[:cloudflare][:valor]
  end

  test "sem tokens, mostra que não está configurado" do
    %w[DO_BILLING_TOKEN CF_ANALYTICS_TOKEN].each { |k| ENV.delete(k) }
    r = CustosInfra.new.to_h
    assert_equal false, r[:digitalocean][:configurado]
    assert_equal false, r[:cloudflare][:configurado]
    assert_equal 0, r[:total]
  end

  test "só admin vê" do
    login("pai@exemplo.com")
    get "/admin/custos", headers: auth
    assert_response :forbidden
  end
end
