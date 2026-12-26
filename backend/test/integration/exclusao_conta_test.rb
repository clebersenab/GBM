require "test_helper"

class ExclusaoContaTest < ActionDispatch::IntegrationTest
  setup do
    @pai = login("pai@exemplo.com")
    @pai.update!(name: "Pai", phone: "85999990000")
    @pai.child_profiles.create!(name: "Gi")
  end

  test "só cadastro: a conta é apagada e não entra mais" do
    delete "/me", headers: auth
    assert_response :success
    assert_equal "apagada", response.parsed_body["resultado"]
    assert_nil Account.find_by(id: @pai.id)
    assert_equal 0, ChildProfile.where(account_id: @pai.id).count
    get "/me", headers: auth
    assert_response :unauthorized
  end

  test "com pagamento: a conta é anonimizada e o pagamento fica" do
    @pai.create_subscription!(plan: "mensal", status: "active", source: "admin", current_period_end: 1.month.from_now)
    @pai.update!(cpf: "529.982.247-25")
    @pai.payments.create!(plan_slug: "mensal", valor_centavos: 1990, pago_em: Time.current)
    delete "/me", headers: auth
    assert_equal "anonimizada", response.parsed_body["resultado"]
    a = Account.find(@pai.id)
    assert_equal "Conta excluída", a.name
    assert_match(/\Aconta-excluida-\d+@anonimo\.invalid\z/, a.email)
    assert_nil a.phone
    assert_nil a.password_digest
    assert_not_nil a.excluida_em
    assert_equal "bloqueado", a.access_status
    assert_equal "canceled", a.subscription.status
    assert_equal 1, a.payments.count
    assert_nil a.cpf
    assert_equal "52998224725", a.payments.first.cpf # o CPF fica só no pagamento
    assert_equal 0, a.child_profiles.count
    assert_equal 0, a.sessions.count
    post "/auth/login", params: { email: "pai@exemplo.com", password: "senha-segura" }, as: :json
    assert_not_equal 200, response.status
  end

  test "a equipe não se exclui pelo app" do
    @pai.update!(admin: true)
    delete "/me", headers: auth
    assert_response :forbidden
    assert Account.exists?(@pai.id)
  end
end
