# Registro de atendimento da família (ligação, WhatsApp, e-mail): quem falou, quando e o quê.
class CreateContatos < ActiveRecord::Migration[8.0]
  def change
    create_table :contatos do |t|
      t.references :account, null: false, foreign_key: true
      t.references :autor, foreign_key: { to_table: :accounts }
      t.string :canal, null: false, default: "whatsapp"
      t.text :texto, null: false
      t.timestamps
    end
    add_column :accounts, :observacoes, :text
  end
end
