# Caixa de áudio (protótipo): a caixa lê o UID da etiqueta NFC do boneco e pergunta ao servidor que áudio tocar.
# Especificação: documento "Caixa GBM: especificação do servidor de áudio".
class CriaCaixaDeAudio < ActiveRecord::Migration[8.0]
  def change
    create_table :caixa_audios do |t|
      t.string :titulo, null: false
      t.string :url, null: false           # MP3 público (site ou R2)
      t.bigint :bytes, null: false
      t.string :sha256, null: false
      t.integer :duracao_s, null: false
      t.integer :versao, null: false, default: 1
      t.timestamps
    end

    create_table :caixa_bonecos do |t|
      t.string :nome, null: false
      t.references :caixa_audio, null: false, foreign_key: true
      t.references :title, foreign_key: true
      t.timestamps
    end

    create_table :caixas do |t|
      t.string :serie, null: false, index: { unique: true }
      t.string :codigo_digest, null: false   # sha256 do código de ativação (o código não fica no banco)
      t.string :token_digest, index: { unique: true }
      t.string :firmware
      t.datetime :ultimo_contato_em
      t.boolean :bloqueada, null: false, default: false
      t.boolean :demo, null: false, default: false  # etiqueta sem cadastro toca o áudio de demonstração
      t.timestamps
    end

    create_table :caixa_etiquetas do |t|
      t.string :uid, null: false, index: { unique: true }
      t.references :caixa_boneco, foreign_key: true   # nil = lida, ainda sem cadastro
      t.boolean :bloqueada, null: false, default: false
      t.integer :leituras, null: false, default: 0
      t.datetime :ultima_leitura_em
      t.references :ultima_caixa, foreign_key: { to_table: :caixas }
      t.timestamps
    end

    create_table :caixa_eventos do |t|
      t.references :caixa, null: false, foreign_key: true
      t.string :tipo, null: false
      t.string :uid
      t.references :caixa_audio, foreign_key: true
      t.datetime :em, null: false
      t.integer :segundos
      t.timestamps
    end
  end
end
