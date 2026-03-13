GETVAL : dialog {
  label = "Senha Inicial de Instalação";
  initial_focus = "senha";
  : text_part {
      key = "tit";
      width = 50;
  }
  : edit_box {
      label = "Senha de Instalação:";
      mnemonic = "S";
      key = "senha";
      allow_accept = true;
      edit_width = 35;
  }
  ok_cancel;
}