# Coleções, boxes, fileiras e vitrine passam a ser cadastrados no admin (antes: data/catalogo.json e campos soltos em cada título).
# Os dados atuais entram como estão: cada fileira ganha uma regra automática, e o que difere dela vira inclusão ou exclusão manual,
# para o catálogo continuar exatamente igual depois do deploy.
class CreateGruposFileirasAjustes < ActiveRecord::Migration[8.0]
  REGRAS = {
    "Clássicos da literatura" => [{ "tipo" => "obra_tipo", "valor" => "livro" }, "Histórias inspiradas em clássicos da literatura."],
    "Do cinema e das séries" => [{ "tipo" => "obra_tipo", "valor" => "filme_serie" }, "Histórias inspiradas em filmes e séries."],
    "Histórias reais" => [{ "tipo" => "grupo", "valor" => "colecao-herois-do-brasil" }, "Histórias de pessoas que existiram de verdade."],
    "Histórias de fé" => [{ "tipo" => "valor", "valor" => "Fé" }, "Histórias da Bíblia, de santos e de fé."],
  }.freeze

  def up
    create_table :grupos do |t|
      t.string :slug, null: false, index: { unique: true }
      t.string :tipo, null: false, default: "colecao"
      t.string :titulo, null: false
      t.text :descricao
      t.jsonb :obra_mae, null: false, default: {}
      t.bigint :arte_image_id
      t.string :arte_path
      t.boolean :vitrine, null: false, default: true
      t.string :titulos, array: true, null: false, default: []
      t.integer :position, null: false, default: 0
      t.timestamps
    end
    create_table :fileiras do |t|
      t.string :slug, null: false, index: { unique: true }
      t.string :nome, null: false
      t.text :descricao
      t.jsonb :regra, null: false, default: {}
      t.string :incluidos, array: true, null: false, default: []
      t.string :excluidos, array: true, null: false, default: []
      t.boolean :landing, null: false, default: true
      t.integer :position, null: false, default: 0
      t.timestamps
    end
    create_table :ajustes do |t|
      t.string :chave, null: false, index: { unique: true }
      t.jsonb :valor, null: false, default: {}
      t.timestamps
    end
    semear
  end

  def down
    drop_table :ajustes
    drop_table :fileiras
    drop_table :grupos
  end

  private

  def semear
    arq = Rails.root.join("..", "data", "catalogo.json")
    dados = File.exist?(arq) ? JSON.parse(File.read(arq)) : {}
    titulos = select_all("SELECT slug, status, em_breve, obra_mae, valores, caminhos, fileiras, colecoes, box, volume, vitrine, position, cover_image_id, capa_path FROM titles").to_a
    arr = ->(v) { v.is_a?(String) ? PG::TextDecoder::Array.new.decode(v) : Array(v) }
    js = ->(v) { v.is_a?(String) ? (JSON.parse(v) rescue {}) : (v || {}) }
    agora = Time.current

    (dados["grupos"] || []).each_with_index do |g, i|
      membros = if g["tipo"] == "box"
        titulos.select { |t| t["box"] == g["id"] }.sort_by { |t| [t["volume"] || 99, t["position"].to_i] }.map { |t| t["slug"] }
      else
        g["titulos"] | titulos.select { |t| arr.(t["colecoes"]).include?(g["id"]) }.map { |t| t["slug"] }
      end
      membros = g["titulos"] if membros.empty?
      execute sanitize(["INSERT INTO grupos (slug, tipo, titulo, descricao, obra_mae, arte_path, vitrine, titulos, position, created_at, updated_at) VALUES (?,?,?,?,?::jsonb,?,?,?::varchar[],?,?,?)",
        g["id"], g["tipo"], g["titulo"], g["descricao"], (g["obra_mae"] || {}).to_json, g["arte"], g.fetch("vitrine", true), "{#{membros.join(',')}}", i, agora, agora])
    end

    nomes = (dados["fileiras_landing"] || []) | titulos.flat_map { |t| arr.(t["fileiras"]) }
    nomes.each_with_index do |nome, i|
      regra, desc = REGRAS[nome] || [{ "tipo" => "nenhuma" }, nil]
      atuais = titulos.select { |t| arr.(t["fileiras"]).include?(nome) }.map { |t| t["slug"] }
      auto = titulos.select { |t| Fileira.casa?(regra, js.(t["obra_mae"]), arr.(t["valores"]), arr.(t["caminhos"]), grupos_de(t["slug"])) }.map { |t| t["slug"] }
      execute sanitize(["INSERT INTO fileiras (slug, nome, descricao, regra, incluidos, excluidos, landing, position, created_at, updated_at) VALUES (?,?,?,?::jsonb,?::varchar[],?::varchar[],?,?,?,?)",
        nome.parameterize, nome, desc, regra.to_json, "{#{(atuais - auto).join(',')}}", "{#{(auto - atuais).join(',')}}", (dados["fileiras_landing"] || []).include?(nome), i, agora, agora])
    end

    visivel = ->(t) { t["status"] == "publicado" || t["em_breve"] }
    com_capa = ->(t) { t["cover_image_id"].present? || t["capa_path"].present? }
    fora = titulos.select { |t| visivel.(t) && com_capa.(t) && !t["vitrine"] }.map { |t| t["slug"] }
    vit = { "descricao" => "Os livros que aparecem na página de apresentação do GBM, para quem ainda não assinou.", "incluidos" => [], "excluidos" => fora }
    execute sanitize(["INSERT INTO ajustes (chave, valor, created_at, updated_at) VALUES ('vitrine', ?::jsonb, ?, ?)", vit.to_json, agora, agora])
  end

  def grupos_de(slug) = select_values(sanitize(["SELECT slug FROM grupos WHERE ? = ANY(titulos)", slug]))
  def sanitize(a) = ActiveRecord::Base.sanitize_sql_array(a)
end
