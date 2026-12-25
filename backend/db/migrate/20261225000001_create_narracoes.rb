# Narração de uma obra (por idioma): o roteiro (texto do livro com as indicações de leitura), a voz, os áudios
# gerados por página e o livro corrido. Só a narração aprovada vai para o leitor e para a caixa.
class CreateNarracoes < ActiveRecord::Migration[8.0]
  def change
    create_table :narracoes do |t|
      t.references :title, null: false, foreign_key: true
      t.string :idioma, null: false, default: "pt"
      t.jsonb :roteiro, null: false, default: {}
      t.string :voz
      t.string :modelo
      t.string :status, null: false, default: "rascunho" # rascunho, gerando, pronta, aprovada, erro
      t.string :tarefa                                    # audicao ou livro, enquanto gera
      t.integer :progresso, null: false, default: 0
      t.integer :total, null: false, default: 0
      t.text :erro
      t.jsonb :audicao, null: false, default: {}          # { voz => [{ pagina, url, duracao_s }] }
      t.jsonb :paginas, null: false, default: []          # [{ pagina, url, duracao_s, bytes }]
      t.string :livro_url
      t.bigint :livro_bytes
      t.string :livro_sha256
      t.integer :livro_duracao_s
      t.datetime :aprovada_em
      t.timestamps
    end
    add_index :narracoes, %i[title_id idioma], unique: true
  end
end
