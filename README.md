# Automação de Usuários

Este projeto foi criado para melhorar um processo interno da empresa onde trabalho e facilitar uma tarefa recorrente do meu dia a dia.

A ideia surgiu da necessidade de agilizar a criação de usuários no Saipos, principalmente usuários de **Caixa** e **Garçom**, evitando o preenchimento manual repetitivo de cada cadastro.

A extensão automatiza boa parte desse processo diretamente pelo navegador.

## O que a extensão faz

Com a extensão é possível informar quantos usuários de Caixa e quantos usuários de Garçom precisam ser criados.

A partir disso, ela realiza o cadastro automaticamente, preenchendo os dados necessários e salvando cada usuário em sequência.

Para usuários de **Caixa**, a extensão seleciona:

```text
1 - Loja
```

Para usuários de **Garçom**, a extensão seleciona:

```text
4 - APP Garçom
```

e também configura:

```text
Utilizando fila única de impressão
```

## Geração automática dos usuários

É possível informar o nome da loja, por exemplo:

```text
Loja de teste
```

A extensão transforma automaticamente esse nome em um domínio:

```text
lojadeteste.com
```

E cria os usuários seguindo este padrão:

```text
caixa1@lojadeteste.com
caixa2@lojadeteste.com
garcom1@lojadeteste.com
```

Os nomes também são preenchidos automaticamente:

```text
Caixa 1
Caixa 2
Garçom 1
```

## Senhas automáticas

Cada usuário recebe uma senha diferente, gerada automaticamente pela extensão.

As senhas possuem:

- 10 caracteres
- Letra maiúscula
- Letra minúscula
- Número
- Caractere especial
- Proteção contra caracteres repetidos em sequência

Ao final do processo, a extensão exibe um resumo como:

```text
Login do sistema:

caixa1@lojadeteste.com | Senha: Ab3#kP7xQ2
caixa2@lojadeteste.com | Senha: X8@mT2qR5z
garcom1@lojadeteste.com | Senha: N4!pLs7Wq1
```

## Por que criei esse projeto

O objetivo principal foi reduzir uma atividade manual e repetitiva do trabalho.

Antes, cada usuário precisava ser criado individualmente, preenchendo nome, e-mail, senha, tipo de usuário e outras configurações.

Com a extensão, consigo informar os dados necessários uma única vez e deixar o processo acontecer automaticamente.

Isso ajuda principalmente a:

- reduzir tempo gasto com cadastros repetitivos;
- diminuir erros de digitação;
- padronizar os usuários criados;
- facilitar a configuração inicial de novas lojas;
- tornar o processo interno mais rápido.

## Como instalar

1. Baixe ou clone este repositório.
2. Abra o Google Chrome.
3. Acesse:

```text
chrome://extensions
```

4. Ative o **Modo do desenvolvedor**.
5. Clique em **Carregar sem compactação**.
6. Selecione a pasta do projeto.
7. Fixe a extensão na barra do Chrome, se desejar.

## Como utilizar

1. Acesse o Saipos.
2. Vá até a tela de **Usuários do Sistema**.
3. Abra a extensão.
4. Informe:
   - quantidade de Caixas;
   - quantidade de Garçons;
   - numeração inicial;
   - nome da loja ou domínio.
5. Clique em **Criar usuários**.
6. Aguarde o processo finalizar.
7. Copie o resumo dos logins e senhas gerados.

## Tecnologias utilizadas

- JavaScript
- HTML
- CSS
- Chrome Extensions
- Manifest V3

## Contexto

Este projeto foi desenvolvido como uma ferramenta de apoio para uso interno no meu trabalho.

Não é uma ferramenta oficial da Saipos e pode precisar de ajustes caso a interface do sistema seja alterada futuramente.

## Autor

**Lucas Tesser**
