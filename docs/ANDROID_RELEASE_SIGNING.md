# Assinatura Android Release do Nexus

Este procedimento cria a chave de assinatura no computador do responsável pelo aplicativo. **Nunca envie o arquivo `nexus-release.jks`, as senhas ou o conteúdo Base64 pelo chat, issues ou commits.**

## 1. Gerar a chave no Windows

Abra o PowerShell em uma pasta segura, fora do repositório do Nexus, e execute:

```powershell
keytool -genkeypair -v -keystore nexus-release.jks -alias nexus-release -keyalg RSA -keysize 2048 -validity 10000
```

O `keytool` solicitará a senha do keystore e os dados do certificado. Guarde a senha em um gerenciador de senhas. Se solicitar uma senha específica para a chave, guarde-a também. Não use uma senha temporária.

Se o comando `keytool` não for reconhecido, use o executável incluído no JDK do Android Studio (normalmente dentro da pasta `jbr\bin`).

## 2. Fazer cópias seguras

Mantenha pelo menos duas cópias protegidas do arquivo `nexus-release.jks`, em locais diferentes. A chave é permanente: perder a chave ou trocar por outra impedirá que o Android atualize instalações Release existentes por cima.

Não coloque o arquivo dentro do repositório. Não o envie por e-mail ou mensageiro sem criptografia.

## 3. Preparar o valor Base64 no PowerShell

Na pasta em que está o arquivo, execute:

```powershell
$bytes = [System.IO.File]::ReadAllBytes("$PWD\nexus-release.jks")
$b64 = [Convert]::ToBase64String($bytes)
Set-Clipboard -Value $b64
```

O conteúdo Base64 ficará na área de transferência. Cole-o diretamente no Secret do GitHub indicado abaixo. Não o cole em conversas ou arquivos versionados.

## 4. Cadastrar os GitHub Actions Secrets

No repositório, abra **Settings → Secrets and variables → Actions → New repository secret** e crie estes quatro Secrets:

| Nome do Secret | Valor |
|---|---|
| `NEXUS_RELEASE_KEYSTORE_BASE64` | Conteúdo Base64 copiado no passo 3 |
| `NEXUS_RELEASE_STORE_PASSWORD` | Senha do keystore |
| `NEXUS_RELEASE_KEY_ALIAS` | `nexus-release` |
| `NEXUS_RELEASE_KEY_PASSWORD` | Senha da chave (pode ser a mesma, se assim foi definida) |

O workflow de Release verifica se os quatro Secrets existem antes de continuar. Os valores nunca são impressos intencionalmente nos logs.

## 5. Antes do primeiro APK Release

- Não desinstale o APK Debug atual ainda.
- Faça um backup pelo próprio Nexus e copie-o para fora do aparelho.
- A primeira instalação Release usa uma assinatura diferente da assinatura Debug atual; portanto, não será uma atualização direta por cima.
- A restauração do backup precisa ser testada em uma instalação Release antes de considerar a migração segura.
- Não execute o workflow Release até a revisão técnica e a autorização do primeiro build.

## Observações

- O workflow `.github/workflows/release-apk.yml` é manual e não gera builds automaticamente.
- O workflow só ficará disponível para execução manual no GitHub Actions depois que esse arquivo existir na branch padrão do repositório. Esta preparação na branch de trabalho não faz merge.
- O Build #379 permanece a referência Debug validada.
