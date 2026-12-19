# Base dos idiomas (português, inglês e espanhol):
# - as traduções de cada livro ficam no próprio título, por idioma, e sobrevivem à troca das páginas;
# - cada criança tem o idioma em que está lendo e a língua nativa;
# - leituras e quiz ficam separados por idioma (o que já existe é português);
# - Minhas palavras: as palavras que a criança tocou no balão de tradução;
# - o plano diz se libera os outros idiomas.
class CriaBaseDeIdiomas < ActiveRecord::Migration[8.0]
  def change
    add_column :titles, :traducoes, :jsonb, default: {}, null: false

    add_column :child_profiles, :idioma, :string, default: "pt", null: false
    add_column :child_profiles, :lingua_nativa, :string, default: "pt", null: false

    add_column :reading_entries, :idioma, :string, default: "pt", null: false
    remove_index :reading_entries, %i[child_profile_id title_id], unique: true
    add_index :reading_entries, %i[child_profile_id title_id idioma], unique: true, name: "idx_leitura_por_idioma"

    add_column :quiz_attempts, :idioma, :string, default: "pt", null: false
    remove_index :quiz_attempts, %i[child_profile_id title_id numero], unique: true, name: "idx_on_child_profile_id_title_id_numero_c8be1701e9"
    add_index :quiz_attempts, %i[child_profile_id title_id idioma numero], unique: true, name: "idx_quiz_por_idioma"

    add_column :plans, :idiomas, :boolean, default: false, null: false

    create_table :palavras do |t|
      t.references :child_profile, null: false, foreign_key: true
      t.references :title, foreign_key: true
      t.string :idioma, null: false
      t.string :termo, null: false
      t.string :chave, null: false
      t.string :traducao, null: false
      t.integer :vezes, default: 1, null: false
      t.timestamps
    end
    add_index :palavras, %i[child_profile_id idioma chave], unique: true

    reversible do |dir|
      # O plano criado no admin em 19/12/2026 é o que libera os idiomas.
      dir.up { execute "UPDATE plans SET idiomas = TRUE WHERE slug = 'e-books-em-todos-os-idiomas'" }
    end
  end
end
