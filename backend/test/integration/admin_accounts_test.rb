require "test_helper"

class AdminAccountsTest < ActionDispatch::IntegrationTest
  test "admin acha a conta pelo e-mail; quem não é admin não acha" do
    alvo = Account.create!(email: "pai@x.com", name: "Pai", password: "senha-segura")
    eu = login
    get "/admin/accounts", params: { email: "pai@x.com" }, headers: auth
    assert_response :forbidden
    eu.update!(admin: true)
    get "/admin/accounts", params: { email: " PAI@x.com " }, headers: auth
    assert_equal [alvo.id, true], response.parsed_body.values_at("id", "tem_senha")
    get "/admin/accounts", params: { email: "ninguem@x.com" }, headers: auth
    assert_response :not_found
  end
end
