export default {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "urn:neomethod:dataset:2.0",
  "type": "object",
  "properties": {
    "metadata": {
      "type": "object",
      "properties": {
        "dataset_id": {
          "type": "string",
          "minLength": 1
        },
        "schema_version": {
          "enum": [
            "2.0"
          ]
        },
        "generator_version": {
          "type": "string",
          "minLength": 1
        },
        "seed": {
          "type": "integer",
          "minimum": 1,
          "maximum": 4294967295
        },
        "source_kind": {
          "enum": [
            "synthetic",
            "imported"
          ]
        },
        "title": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "dataset_id",
        "schema_version",
        "generator_version",
        "seed",
        "source_kind",
        "title"
      ],
      "additionalProperties": false
    },
    "settings": {
      "type": "object",
      "properties": {
        "theta_pct": {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        "target_mastery_pct": {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        "caliper_pp": {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        "min_n": {
          "type": "integer",
          "minimum": 1
        },
        "min_coverage_pct": {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        "donor_margin_pp": {
          "type": "integer",
          "minimum": 0,
          "maximum": 100
        },
        "repeat_budget": {
          "type": "integer",
          "minimum": 0
        },
        "max_transfers": {
          "type": "integer",
          "minimum": 0
        }
      },
      "required": [
        "theta_pct",
        "target_mastery_pct",
        "caliper_pp",
        "min_n",
        "min_coverage_pct",
        "donor_margin_pp",
        "repeat_budget",
        "max_transfers"
      ],
      "additionalProperties": false
    },
    "sources": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "source_id": {
            "type": "string",
            "minLength": 1
          },
          "title": {
            "type": "string",
            "minLength": 1
          },
          "url": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "minLength": 1
          },
          "note": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "source_id",
          "title",
          "url",
          "status",
          "note"
        ],
        "additionalProperties": false
      }
    },
    "goals": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "goal_code": {
            "type": "string",
            "pattern": "^5\\.1\\.2\\.(14|15|16|17|18)$"
          },
          "grade": {
            "enum": [
              5
            ]
          },
          "label_ru": {
            "type": "string",
            "minLength": 1
          },
          "label_kk": {
            "type": "string",
            "minLength": 1
          },
          "source_id": {
            "type": "string",
            "minLength": 1
          },
          "edition_status": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "goal_code",
          "grade",
          "label_ru",
          "label_kk",
          "source_id",
          "edition_status"
        ],
        "additionalProperties": false
      }
    },
    "editions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "edition_id": {
            "type": "string",
            "minLength": 1
          },
          "label": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "edition_id",
          "label"
        ],
        "additionalProperties": false
      }
    },
    "classes": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "class_id": {
            "type": "string",
            "minLength": 1
          },
          "label": {
            "type": "string",
            "minLength": 1
          },
          "grade": {
            "enum": [
              5
            ]
          },
          "language": {
            "enum": [
              "ru",
              "kk"
            ]
          },
          "edition_id": {
            "type": "string",
            "minLength": 1
          },
          "period": {
            "type": "string",
            "minLength": 1
          },
          "expected_students": {
            "type": [
              "integer",
              "null"
            ],
            "minimum": 0
          },
          "pre_form_id": {
            "type": "string",
            "minLength": 1
          },
          "post_form_id": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "class_id",
          "label",
          "grade",
          "language",
          "edition_id",
          "period",
          "expected_students",
          "pre_form_id",
          "post_form_id"
        ],
        "additionalProperties": false
      }
    },
    "students": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "student_id": {
            "type": "string",
            "minLength": 1
          },
          "class_id": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "student_id",
          "class_id"
        ],
        "additionalProperties": false
      }
    },
    "forms": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "form_id": {
            "type": "string",
            "minLength": 1
          },
          "grade": {
            "enum": [
              5
            ]
          },
          "language": {
            "enum": [
              "ru",
              "kk"
            ]
          },
          "phase": {
            "enum": [
              "pre",
              "post"
            ]
          },
          "family": {
            "type": "string",
            "minLength": 1
          },
          "blueprint_id": {
            "type": "string",
            "minLength": 1
          },
          "version": {
            "type": "string",
            "minLength": 1
          },
          "declared_parallel": {
            "type": "boolean"
          },
          "comparability_note": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "form_id",
          "grade",
          "language",
          "phase",
          "family",
          "blueprint_id",
          "version",
          "declared_parallel",
          "comparability_note"
        ],
        "additionalProperties": false
      }
    },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "item_id": {
            "type": "string",
            "minLength": 1
          },
          "form_id": {
            "type": "string",
            "minLength": 1
          },
          "goal_code": {
            "type": "string",
            "pattern": "^5\\.1\\.2\\.(14|15|16|17|18)$"
          },
          "slot": {
            "type": "integer",
            "minimum": 1,
            "maximum": 5
          },
          "max_score": {
            "type": "integer",
            "minimum": 1
          },
          "parts": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "part_id": {
                  "type": "string",
                  "minLength": 1
                },
                "kind": {
                  "enum": [
                    "reduce",
                    "expand",
                    "common",
                    "compare",
                    "mixed",
                    "same",
                    "different"
                  ]
                },
                "params": {
                  "type": "array",
                  "items": {
                    "type": [
                      "integer",
                      "string"
                    ]
                  }
                },
                "prompt": {
                  "type": "string",
                  "minLength": 1
                },
                "answer": {
                  "type": "string",
                  "minLength": 1
                },
                "points": {
                  "type": "integer",
                  "minimum": 1
                },
                "rubric": {
                  "type": "string",
                  "minLength": 1
                }
              },
              "required": [
                "part_id",
                "kind",
                "params",
                "prompt",
                "answer",
                "points",
                "rubric"
              ],
              "additionalProperties": false
            },
            "minItems": 2,
            "maxItems": 2
          }
        },
        "required": [
          "item_id",
          "form_id",
          "goal_code",
          "slot",
          "max_score",
          "parts"
        ],
        "additionalProperties": false
      }
    },
    "item_results": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "student_id": {
            "type": "string",
            "minLength": 1
          },
          "item_id": {
            "type": "string",
            "minLength": 1
          },
          "score": {
            "type": "integer",
            "minimum": 0
          },
          "attempts": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "part_id": {
                  "type": "string",
                  "minLength": 1
                },
                "answer": {
                  "type": "string"
                },
                "points": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "part_id",
                "answer",
                "points"
              ],
              "additionalProperties": false
            },
            "minItems": 2,
            "maxItems": 2
          }
        },
        "required": [
          "student_id",
          "item_id",
          "score",
          "attempts"
        ],
        "additionalProperties": false
      }
    },
    "diagnoses": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "student_id": {
            "type": "string",
            "minLength": 1
          },
          "goal_code": {
            "type": "string",
            "pattern": "^5\\.1\\.2\\.(14|15|16|17|18)$"
          },
          "pre_score": {
            "type": "integer",
            "minimum": 0
          },
          "post_score": {
            "type": "integer",
            "minimum": 0
          },
          "max_score": {
            "type": "integer",
            "minimum": 1
          }
        },
        "required": [
          "student_id",
          "goal_code",
          "pre_score",
          "post_score",
          "max_score"
        ],
        "additionalProperties": false
      }
    },
    "teaching_hours": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "class_id": {
            "type": "string",
            "minLength": 1
          },
          "goal_code": {
            "type": "string",
            "pattern": "^5\\.1\\.2\\.(14|15|16|17|18)$"
          },
          "actual_hours": {
            "type": "integer",
            "minimum": 0
          },
          "unit": {
            "enum": [
              "academic_hour"
            ]
          }
        },
        "required": [
          "class_id",
          "goal_code",
          "actual_hours",
          "unit"
        ],
        "additionalProperties": false
      }
    },
    "review_plan": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "class_id": {
            "type": "string",
            "minLength": 1
          },
          "goal_code": {
            "type": "string",
            "pattern": "^5\\.1\\.2\\.(14|15|16|17|18)$"
          },
          "before_hours": {
            "type": "integer",
            "minimum": 0
          },
          "min_hours": {
            "type": "integer",
            "minimum": 0
          },
          "max_hours": {
            "type": "integer",
            "minimum": 0
          },
          "locked": {
            "type": "boolean"
          }
        },
        "required": [
          "class_id",
          "goal_code",
          "before_hours",
          "min_hours",
          "max_hours",
          "locked"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "metadata",
    "settings",
    "sources",
    "goals",
    "editions",
    "classes",
    "students",
    "forms",
    "items",
    "item_results",
    "diagnoses",
    "teaching_hours",
    "review_plan"
  ],
  "additionalProperties": false
};
