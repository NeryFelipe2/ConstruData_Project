dcl_settings : default_dcl_settings { audit_level = 1; }

espec_tb_ph : dialog {
  label = "'Layout' das Indicações";
  : row {
    : column {
      : boxed_row {
        label = "Quais items indicar:";
        : column {
          : toggle {
            label = "Diâmetro";
            mnemonic = "m";
            key = "dia";
          }
          : toggle {
            label = "Fluxo";
            mnemonic = "x";
            key = "flu";
          }
        }
        : column {
          : toggle {
            label = "Inclinação";
            mnemonic = "n";
            key = "inc";
          }
          : toggle {
            label = "Comprimento";
            mnemonic = "o";
            key = "cmp";
          }
        }
        : column {
          : toggle {
            label = "Trecho";
            mnemonic = "T";
            key = "trc";
          }
        }
      }
      : row {
        : boxed_column {
          label = "Diâmetro";
          mnemonic = "D";
          : row {
            : radio_button {
              key = "d1";
            }
            : radio_button {
              key = "d2";
            }
            : radio_button {
              key = "d3";
            }
          }
          : text_part {
            key = "t1d";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : text_part {
            key = "t2d";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : row {
            : radio_button {
              key = "d4";
            }
            : radio_button {
              key = "d5";
            }
            : radio_button {
              key = "d6";
            }
          }
        }
        : boxed_column {
          label = "Inclinação";
          mnemonic = "I";
          : row {
            : radio_button {
              key = "i1";
            }
            : radio_button {
              key = "i2";
            }
            : radio_button {
              key = "i3";
            }
          }
          : text_part {
            key = "t1i";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : text_part {
            key = "t2i";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : row {
            : radio_button {
              key = "i4";
            }
            : radio_button {
              key = "i5";
            }
            : radio_button {
              key = "i6";
            }
          }
        }
        : boxed_column {
          label = "Comprim.";
          mnemonic = "C";
          : row {
            : radio_button {
              key = "c1";
            }
            : radio_button {
              key = "c2";
            }
            : radio_button {
              key = "c3";
            }
          }
          : text_part {
            key = "t1c";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : text_part {
            key = "t2c";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : row {
            : radio_button {
              key = "c4";
            }
            : radio_button {
              key = "c5";
            }
            : radio_button {
              key = "c6";
            }
          }
        }
        : boxed_column {
          label = "Trecho";
          mnemonic = "T";
          : row {
            : radio_button {
              key = "t1";
            }
            : radio_button {
              key = "t2";
            }
            : radio_button {
              key = "t3";
            }
          }
          : text_part {
            key = "t1t";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : text_part {
            key = "t2t";
            alignment = centered;
            fixed_width = true;
            width = 12;
          }
          : row {
            : radio_button {
              key = "t4";
            }
            : radio_button {
              key = "t5";
            }
            : radio_button {
              key = "t6";
            }
          }
        }
      }
    }
    : boxed_column {
      label = "Fluxo";
      mnemonic = "F";
      : row {
        alignment = centered;
        children_alignment = centered;
        spacer_0;
        spacer_1;
        : radio_button {
          key = "f7";
          alignment = centered;
        }
        : spacer {
        }
      }
      : row {
        : radio_button {
          key = "f1";
        }
        : radio_button {
          key = "f2";
        }
        : radio_button {
          key = "f3";
        }
      }
      : text_part {
        key = "t1f";
        alignment = centered;
        fixed_width = true;
        width = 12;
      }
      : row {
        spacer_0;
        spacer_1;
        : radio_button {
          key = "f8";
        }
        : spacer {
        }
      }
      : text_part {
        key = "t2f";
        alignment = centered;
        fixed_width = true;
        width = 12;
      }
      : row {
        : radio_button {
          key = "f4";
        }
        : radio_button {
          key = "f5";
        }
        : radio_button {
          key = "f6";
        }
      }
      : row {
        spacer_1;
        spacer_0;
        : radio_button {
          key = "f9";
        }
        : spacer {
        }
      }
    }
  }
  : row {
    : column {
      : row {
        : boxed_row {
          label = "Diâmetro:";
          mnemonic = "e";
          : column {
            : edit_box {
              label = "Prefixo:";
              key = "d_p";
              edit_width = 4;
            }
            : toggle {
              label = "Sufixo";
              key = "d_s";
            }
          }
        }
        : boxed_row {
          label = "Comprimento";
          mnemonic = "t";
          : column {
            : row {
              : edit_box {
                label = "Prefixo:";
                key = "c_p";
                edit_width = 4;
              }
              : toggle {
                label = "Sufixo";
                mnemonic = "S";
                key = "c_s";
              }
            }
            : row {
              : edit_box {
                label = "Casas Decimais:";
                key = "cmp_dec";
                edit_width = 3;
              }
              : spacer {
                width = 13;
              }
            }
          }
        }
      }
      : row {
        : boxed_row {
          label = "Inclinação";
          mnemonic = "l";
          : edit_box {
            label = "Prefixo";
            mnemonic = "P";
            key = "i_p";
            edit_width = 4;
          }
          : popup_list {
            key = "i_u";
            edit_width = 5;
            list = "m/m\n%\n ";
          }
          : toggle {
            label = "Sufixo";
            key = "i_s";
          }
        }
        : boxed_column {
          label = "Fluxo (tamanho)";
          : edit_box {
            label = "Seta (cm):";
            mnemonic = "T";
            key = "f_t";
            edit_width = 4;
          }
          : row {
            : spacer {
            }
            : toggle {
              label = "Sólido";
              key = "flx_solid";
            }
          }
        }
      }
    }
    : boxed_column {
      label = "Trecho:";
      mnemonic = "T";
      : text_part {
        label = "Prefixo:";
        key = "t_tp";
        alignment = centered;
        fixed_width = true;
        width = 8;
      }
      : edit_box {
        key = "t_p";
        edit_width = 4;
      }
      : spacer {
      }
      : text_part {
        label = "Sufixo:";
        key = "t_ts";
        alignment = centered;
        fixed_width = true;
        width = 8;
      }
      : edit_box {
        key = "t_s";
        edit_width = 4;
      }
    }
  }
  : boxed_row {
    label = "Afastamentos:";
    : edit_box {
      label = "Do Tubo (cm):";
      key = "distv";
      edit_width = 5;
    }
    : spacer {
    }
    : edit_box {
      label = "Entre indicações (cm):";
      key = "disth";
      edit_width = 5;
    }
  }
  : row {
    : spacer {
    }
    : button {
      label = "Aplicar";
      mnemonic = "A";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 14;
    }
    : button {
      label = "Cancelar";
      mnemonic = "r";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 14;
    }
    : spacer {
    }
  }
}

espec_prumada_ph : dialog {
  label = "Indicação de Prumada";
  : boxed_column {
    : row {
      : edit_box {
        label = "Identificação:";
        mnemonic = "I";
        key = "txt";
        edit_width = 5;
      }
      : button {
        label = "+";
        key = "mais";
        fixed_width = true;
        width = 1;
      }
      : button {
        label = "-";
        key = "menos";
        fixed_width = true;
        width = 1;
      }
      : spacer {
        width = 5;
      }
    }
    : row {
      : column {
        : list_box {
          label = "Prumada";
          mnemonic = "P";
          key = "lst";
          fixed_height = true;
          fixed_width = true;
          height = 13;
          width = 17;
        }
        : edit_box {
          label = "Rotação:";
          mnemonic = "R";
          key = "angulo";
          edit_width = 4;
        }
      }
      : column {
        : boxed_column {
          label = "Diâmetro";
          : edit_box {
            label = "Diâmetro:";
            mnemonic = "D";
            key = "fi";
            edit_width = 5;
          }
          : row {
            : toggle {
              label = "Prefixo";
              mnemonic = "P";
              key = "fi_pre";
            }
            : toggle {
              label = "Sufixo";
              mnemonic = "S";
              key = "fi_suf";
            }
          }
        }
        : boxed_radio_column {
          label = "Layout";
          : radio_button {
            label = "Círculo";
            mnemonic = "C";
            key = "lay_0";
          }
          : radio_button {
            label = "Ellipse";
            mnemonic = "E";
            key = "lay_1";
          }
          : radio_button {
            label = "Retângulo";
            mnemonic = "R";
            key = "lay_2";
          }
          : radio_button {
            label = "Nenhum";
            mnemonic = "N";
            key = "lay_3";
          }
        }
      }
    }
  }
  : row {
    : spacer {
    }
    : button {
      label = "Inserir";
      mnemonic = "I";
      key = "accept";
      fixed_width = true;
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
    }
  }
}

espec_leg_ph : dialog {
  label = "Legenda";
  initial_focus = "prefixo";
  : boxed_column {
    : edit_box {
      label = "Prefixo da Indicação:";
      mnemonic = "P";
      key = "prefixo";
      allow_accept = true;
      edit_width = 7;
    }
    : toggle {
      label = "Não utilizar prefixo";
      mnemonic = "N";
      key = "sem";
    }
  }
  : row {
    : spacer {
    }
    : button {
      label = "Indicar";
      mnemonic = "I";
      key = "accept";
      fixed_width = true;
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
    }
  }
}

gera_leg_ph : dialog {
  label = "Gerar Quadro da Legenda";
  initial_focus = "prefixo";
  : boxed_column {
    : edit_box {
      label = "Gerar legenda do prefixo:";
      mnemonic = "G";
      key = "prefixo";
      allow_accept = true;
      edit_width = 7;
    }
    : toggle {
      label = "Gerar para Todos os prefixos";
      mnemonic = "T";
      key = "todos";
    }
    : toggle {
      label = "Gerar das Legendas Especiais";
      mnemonic = "E";
      key = "leg_esp";
    }
  }
  : row {
    : spacer {
    }
    : button {
      label = "Gerar";
      mnemonic = "G";
      key = "accept";
      fixed_width = true;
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
    }
  }
}

