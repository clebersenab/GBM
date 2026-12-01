require "test_helper"

class ParentAndProfilesTest < ActionDispatch::IntegrationTest
  test "criar, editar e apagar perfil sem PIN, com foco dos pais" do
    login
    post "/profiles", params: { profile: { name: "Bento", avatar: "leao" } }, headers: auth
    assert_response :unprocessable_entity, "data de nascimento é obrigatória ao criar"
    post "/profiles", params: { profile: { name: "Bento", avatar: "leao", birth_date: (Date.current - 7.years).to_s } }, headers: auth
    assert_response :created
    assert_equal ["6-8", Date.current.year - 7], response.parsed_body.values_at("age_band", "birth_year")
    id = response.parsed_body["id"]
    patch "/profiles/#{id}", params: { profile: { name: "Bentinho", focus_valores: %w[Coragem Fé], focus_caminhos: ["Medicina"] } }, headers: auth
    assert_response :ok
    assert_equal %w[Coragem Fé], response.parsed_body["focus_valores"]
    patch "/profiles/#{id}", params: { profile: { birth_date: (Date.current + 1).to_s } }, headers: auth
    assert_response :unprocessable_entity
    patch "/profiles/#{id}", params: { profile: { birth_date: "" } }, headers: auth
    assert_equal Date.current.year - 7, response.parsed_body["birth_year"], "campo vazio não apaga a data"
    patch "/profiles/#{id}", params: { profile: { focus_valores: %w[A B C D E F] } }, headers: auth
    assert_response :unprocessable_entity
    delete "/profiles/#{id}", headers: auth
    assert_response :no_content
  end

  test "família não vê nem mexe em perfis de outra" do
    other = login("outra@exemplo.com")
    other.child_profiles.create!(name: "Pedro")
    login("pai@exemplo.com")
    get "/profiles", headers: auth
    assert_equal [], response.parsed_body
    delete "/profiles/#{other.child_profiles.first.id}", headers: auth
    assert_response :not_found
    get "/profiles/#{other.child_profiles.first.id}/library", headers: auth
    assert_response :not_found
  end

  test "limite de 5 perfis" do
    account = login
    5.times { |i| account.child_profiles.create!(name: "Filho #{i}") }
    post "/profiles", params: { profile: { name: "Sexto", birth_date: "2022-03-10" } }, headers: auth
    assert_response :unprocessable_entity
  end
end
