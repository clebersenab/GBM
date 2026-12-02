# Fluxo editorial: cada história (nova ou já publicada) ganha uma "edição" que passa por
# proposta -> escrita -> ilustração -> aprovação -> publicada. A versão no ar só muda ao publicar.
class CreateEdicoes < ActiveRecord::Migration[8.0]
  def change
    add_column :accounts, :escritor, :boolean, default: false, null: false
    add_column :accounts, :ilustrador, :boolean, default: false, null: false

    create_table :edicoes do |t|
      t.references :title, null: false, foreign_key: true
      t.string :etapa, null: false, default: "proposta"
      t.string :titulo, null: false
      t.text :sinopse
      t.jsonb :obra_mae, null: false, default: {}
      t.string :valores, array: true, null: false, default: []
      t.string :caminhos, array: true, null: false, default: []
      t.text :briefing
      t.references :escritor, foreign_key: { to_table: :accounts }
      t.references :ilustrador, foreign_key: { to_table: :accounts }
      t.references :capa_image, foreign_key: { to_table: :stored_images }
      t.jsonb :ia, null: false, default: {}
      t.jsonb :paginas, null: false, default: []
      t.jsonb :quiz, null: false, default: []
      t.jsonb :vocabulario, null: false, default: []
      t.jsonb :historico, null: false, default: []
      t.text :devolucao
      t.datetime :etapa_desde
      t.datetime :publicada_em
      t.timestamps
    end
    add_index :edicoes, :etapa
    add_index :edicoes, :title_id, unique: true, where: "etapa NOT IN ('publicada', 'cancelada')", name: "index_edicoes_uma_aberta_por_titulo"
  end
end
