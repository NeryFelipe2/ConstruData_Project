dcl_settings : default_dcl_settings { audit_level = 1; }

dim_hid : dialog {
  label = "Planilha - NBR 10897";
  key = "label";
  : text_part {
    key = "tit1";
    fixed_width = true;
    width = 108;
  }
  : text_part {
    key = "tit2";
    fixed_width = true;
    width = 108;
  }
  : list_box {
    key = "lst";
    fixed_height = true;
    fixed_width = true;
    height = 20;
    multiple_select = true;
    tabs = "12 14 24 32 38 46 53 60 68 76 83 90 97";
    width = 107;
  }
  : row {
    : button {
      label = "Gripar na tela as conexões e tubos do(s) trecho(s)";
      mnemonic = "M";
      key = "gripar_trecho";
    }
  }
  : row {
    : boxed_row {
      label = "Exportar Planilha";
      : toggle {
        label = "Texto (.TXT)";
        mnemonic = "T";
        key = "gera_txt";
      }
      : toggle {
        label = "Excel (.CSV)";
        mnemonic = "E";
        key = "gera_csv";
      }
      : toggle {
        label = "No desenho";
        mnemonic = "N";
        key = "gera_dwg";
      }
    }
    : boxed_row {
      : button {
        label = "Identificar Trechos";
        mnemonic = "I";
        key = "id_trecho";
      }
      : button {
        label = "Zoom";
        mnemonic = "Z";
        key = "zoom";
      }
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "accept";
      fixed_width = true;
      height = 2.8;
      is_default = true;
      width = 10;
    }
  }
}

