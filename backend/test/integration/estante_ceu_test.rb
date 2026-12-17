require "test_helper"

class EstanteCeuTest < ActionDispatch::IntegrationTest
  setup do
    @account = login
    @gigi = @account.child_profiles.create!(name: "Gigi")
    @bento = @account.child_profiles.create!(name: "Bento")
    @t = title("santos-dumont")
    @t.update!(obra_mae: { "titulo" => "Os Meus Balões", "autor" => "Santos Dumont", "tipo" => "livro", "idade" => "10+" })
    title("whiplash-gbm").update!(obra_mae: { "titulo" => "Whiplash", "tipo" => "filme", "idade" => "16+" })
  end

  test "ano de nascimento ajusta a faixa e tem limite" do
    patch "/profiles/#{@gigi.id}", params: { profile: { birth_year: Date.current.year - 6 } }, headers: auth, as: :json
    assert_equal [Date.current.year - 6, "6-8"], response.parsed_body.values_at("birth_year", "age_band")
    patch "/profiles/#{@gigi.id}", params: { profile: { birth_year: 1990 } }, headers: auth, as: :json
    assert_response :unprocessable_entity
  end

  test "avançar no livro acende a noite; a mesma noite não conta duas vezes" do
    travel_to Time.zone.parse("2026-11-30 21:00 -03:00") do
      put "/profiles/#{@gigi.id}/library/santos-dumont", params: { status: "lendo", page: 3 }, headers: auth
      put "/profiles/#{@gigi.id}/library/santos-dumont", params: { page: 5 }, headers: auth
      put "/profiles/#{@bento.id}/library/santos-dumont", params: { status: "lendo", page: 1 }, headers: auth
    end
    travel_to Time.zone.parse("2026-12-01 02:00 -03:00") do # madrugada conta para a noite anterior
      put "/profiles/#{@gigi.id}/library/santos-dumont", params: { page: 8 }, headers: auth
    end
    travel_to Time.zone.parse("2026-12-02 20:00 -03:00") do
      put "/profiles/#{@gigi.id}/library/santos-dumont", params: { page: 8 }, headers: auth # não avançou
      get "/ceu", headers: auth
      c = response.parsed_body
      assert_equal 1, c["total"]
      assert_equal [1, 1], c["perfis"].map { |p| p["noites"] }
      assert_nil c["semana"]["meta"], "a semana não tem meta"
      assert_equal 1, c["semana"]["noites"]
      assert_equal 7, c["semana"]["dias"].size
      assert c["semana"]["dias"].first["lida"], "segunda, 30/11, foi lida"
      assert_nil c["marcos"].first["em"]
    end
  end

  test "estante mostra a obra semente dos livros lidos de que a criança gostou e marca o reencontro" do
    put "/profiles/#{@gigi.id}/library/santos-dumont", params: { status: "lido" }, headers: auth
    put "/profiles/#{@gigi.id}/library/whiplash-gbm", params: { status: "lendo", page: 2 }, headers: auth
    get "/profiles/#{@gigi.id}/estante", headers: auth
    assert_empty response.parsed_body["obras"], "lido sem o gostou ainda não entra"
    put "/profiles/#{@gigi.id}/library/santos-dumont", params: { liked: true }, headers: auth
    get "/profiles/#{@gigi.id}/estante", headers: auth
    obras = response.parsed_body["obras"]
    assert_equal [["Os Meus Balões", "livro", 10]], obras.map { |o| o.values_at("obra", "tipo", "idade") }
    put "/profiles/#{@gigi.id}/estante/santos-dumont", params: { reencontrado: true }, headers: auth
    assert response.parsed_body["reencontrado_em"].present?
    put "/profiles/#{@gigi.id}/estante/whiplash-gbm", params: { reencontrado: true }, headers: auth
    assert_response :not_found, "só livro lido entra na estante"
    put "/profiles/#{@gigi.id}/library/santos-dumont", params: { liked: false }, headers: auth
    get "/profiles/#{@gigi.id}/estante", headers: auth
    assert_empty response.parsed_body["obras"], "quem não gostou não guarda o clássico"
  end
end
