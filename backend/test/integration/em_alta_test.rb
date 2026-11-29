require "test_helper"

class EmAltaTest < ActionDispatch::IntegrationTest
  test "em alta conta perfis dos últimos 30 dias, só publicados com leitura, mais recente desempata" do
    a = login("a@exemplo.com")
    k1, k2 = a.child_profiles.create!(name: "Um"), a.child_profiles.create!(name: "Dois")
    moby, hamlet, velho, novo = title("moby-dick"), title("hamlet"), title("iracema"), title("o-novo")
    title("sem-leitura")
    [k1, k2].each { |k| k.reading_entries.create!(title: moby, status: "lido") }
    k1.reading_entries.create!(title: hamlet, status: "lendo", started_at: 5.days.ago)
    k2.reading_entries.create!(title: novo, status: "lendo", started_at: 1.day.ago)
    k1.reading_entries.create!(title: velho, status: "lido", started_at: 40.days.ago, updated_at: 40.days.ago)

    get "/titles/em-alta", headers: auth
    assert_response :success
    items = response.parsed_body["items"].map { |i| [i["slug"], i["readers"]] }
    assert_equal [["moby-dick", 2], ["o-novo", 1], ["hamlet", 1]], items
  end
end
