lixo_lixo : dialog {
label = "Escala de Plotagem";
initial_focus = "b1";
: boxed_column {
: edit_box {
label = "Escala de Plotagem: 1/";
 mnemonic = "E";
key = "b1";
edit_width = 7;
fixed_width = true;
alignment = right;
}
: toggle {
label = "Inserir Margem e Selo";
 mnemonic = "I";
key = "b2";
}
: toggle {
label = "Bloquear Zoom p/ manter a escala";
 mnemonic = "B";
key = "b3";
}
}
: row {
: spacer { width = 1; }
  : button {
    label = "Ok";
    mnemonic = "O";
    key = "accept";
    fixed_width = true;
    alignment = centered;
    is_default = true;
    width = 12;
  }
  : button {
    label = "Cancelar";
    mnemonic = "C";
    key = "cancel";
    fixed_width = true;
    is_cancel = true;
    width = 12;
  }
  : spacer {
    width = 1;
  }
}
}
