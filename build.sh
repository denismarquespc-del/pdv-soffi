#!/bin/sh
# Monta o index.html. As senhas e a chave da ponte vêm de arquivos fora do repositório.
S="$1"
PDV_USERS="$(cat "$S/.users.json")" PDV_ATIVACAO="$(cat "$S/.ativacao")" PDV_PONTE="{\"u\":\"$(cat "$S/.ponte_url")\",\"k\":\"$(cat "$S/.ponte_key")\"}" python3 src/build.py
