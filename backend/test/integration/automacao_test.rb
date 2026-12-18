require "test_helper"

# Token do assistente: só um admin humano gera; o token entra na API admin como a conta do assistente.
class AutomacaoTest < ActionDispatch::IntegrationTest
  test "admin gera o acesso do assistente e o token funciona na API admin" do
    bot = Account.create!(email: "assistente@gbmhistorias.com.br", password: "x" * 20, admin: true, name: "Assistente")
    adm = login("adm@exemplo.com"); adm.update!(admin: true)
    post "/admin/automacao/token", headers: auth
    assert_response :created
    tok = response.parsed_body["token"]
    get "/me", headers: { "Authorization" => "Bearer #{tok}" }
    assert_equal bot.email, response.parsed_body["email"]

    post "/admin/automacao/token", headers: { "Authorization" => "Bearer #{tok}" }
    assert_response :forbidden, "o assistente não renova o próprio acesso"
  end

  test "quem não é admin não gera" do
    Account.create!(email: "assistente@gbmhistorias.com.br", password: "x" * 20, admin: true)
    login("pai@exemplo.com")
    post "/admin/automacao/token", headers: auth
    assert_response :forbidden
  end
end
