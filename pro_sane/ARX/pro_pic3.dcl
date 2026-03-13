GETVAL2 : dialog {
  label = "Senha de Instalação";
  initial_focus = "senha";
  : text_part {
      key = "tit";
      alignment = centered;
      width = 55;
  }
  : text_part {
      key = "tit2";
      alignment = centered;
      width = 55;
  }
  : edit_box {
      label = "Chave desta Instalação:";
      mnemonic = "C";
      key = "chave";
      allow_accept = false;
      edit_width = 40;
  }
  : text_part {
      label = "Solicite a senha enviando a chave acima para o e-mail:";
      alignment = centered;
      width = 55;
  }
  : text_part {
      label = "senhas.multiplus@gmail.com";
      alignment = centered;
      width = 55;
  }
  : edit_box {
      label = "  Senha da Chave acima:";
      mnemonic = "S";
      key = "senha";
      allow_accept = true;
      edit_width = 40;
  }
  ok_cancel;
}
