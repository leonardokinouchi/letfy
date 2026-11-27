# Letfy

App Android de música offline feito com **React Native, Expo e Kotlin**. O projeto explora a integração entre uma interface em TypeScript e recursos nativos de download, armazenamento e reprodução no Android.

<p>
  <img src="docs/buscar-natureza.png" alt="Busca no tema Natureza" width="220">
  <img src="docs/aparencia-escuro.png" alt="Seleção de aparência no tema Escuro" width="220">
</p>

## Funcionalidades

- Busca de vídeos pela YouTube Data API v3 com sua própria chave.
- Biblioteca offline em SQLite e playlists locais.
- Downloads em fila com WorkManager e integração nativa com yt-dlp. Use o recurso apenas para conteúdo que você tem autorização para baixar.
- Reprodução em segundo plano, fila, modo aleatório e repetição de faixa ou lista.
- Temas Claro, Escuro e Natureza.

## Testar o APK de demonstração

Compile o APK seguindo os passos abaixo e instale o arquivo gerado. A demonstração aparece como **Letfy Demo** e usa o pacote `com.anonymous.spotle.demo`, com armazenamento separado. Ela pode coexistir com a instalação pessoal.

Para habilitar a busca, ative a **YouTube Data API v3** no seu projeto do Google Cloud, crie uma chave e restrinja seu uso a essa API. No app, abra **Buscar → Configurações → YouTube**, cole a chave e toque em **Salvar chave**. Você pode trocar ou remover a chave no mesmo lugar.

O APK não inclui uma chave pronta. O app guarda a chave informada no armazenamento local e consulta a API na sua cota. A biblioteca e a reprodução de arquivos já salvos funcionam sem a chave.

## Rodar o código

Você precisa do Node.js 20+, Android SDK (API 36), NDK 27.1.12297006 e JDK 17 ou 21. O projeto tem código nativo e precisa de uma build Android, fora do Expo Go.

```powershell
git clone https://github.com/leonardokinouchi/letfy.git
cd letfy
npm ci
npm run android
```

Configure `JAVA_HOME` e `ANDROID_HOME` conforme sua instalação. Nenhum `.env` é necessário para o app. A pasta `android/` contém os recursos e ajustes nativos usados pela build.

## Compilar a demonstração

No Windows, a partir da raiz:

```powershell
$env:NODE_ENV = 'production'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_NO_CLIENT_ENV_VARS = '1'
Set-Location android
.\gradlew.bat :app:assembleRelease -PletfyDemo=true '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

O resultado fica em `android/app/build/outputs/apk/release/app-release.apk`. A demonstração usa a assinatura de debug local do Android SDK. Para atualizar uma instalação pessoal existente, mantenha o identificador e a chave de assinatura original em ambiente privado.

## Arquitetura

Veja como a interface, o catálogo SQLite e o módulo Kotlin trabalham juntos na [documentação de arquitetura](docs/arquitetura.md).

## Verificações

```powershell
npm run typecheck
npm run lint
npm test
```

O módulo de download usa youtubedl-android, sob GPL-3.0. O player usa @rntp/player v5, que tem condições próprias para uso comercial. Consulte as licenças das dependências antes de redistribuir o APK.
