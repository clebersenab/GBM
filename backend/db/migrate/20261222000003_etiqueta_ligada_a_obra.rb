# Um boneco toca uma história só: a etiqueta passa a ser ligada direto à obra (title),
# e o áudio da caixa é a narração da obra. A camada "boneco" deixa de existir.
class EtiquetaLigadaAObra < ActiveRecord::Migration[8.0]
  def up
    add_reference :caixa_etiquetas, :title, foreign_key: true
    add_reference :caixa_audios, :title, foreign_key: true
    add_column :caixa_audios, :demo, :boolean, null: false, default: false
    execute "UPDATE caixa_audios SET demo = TRUE WHERE titulo = 'Demonstração (caixinha de música)'"
    remove_reference :caixa_etiquetas, :caixa_boneco, foreign_key: true
    drop_table :caixa_bonecos
  end

  def down
    raise ActiveRecord::IrreversibleMigration
  end
end
