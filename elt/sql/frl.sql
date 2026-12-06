{% if 'lunch_program' in mapping.values() %}

SELECT
    school_year,
    state_code,
    ncessch,
    max(student_count) FILTER (lunch_program = 'Free lunch qualified') AS free_lunch,
    max(student_count) FILTER (lunch_program = 'Reduced-price lunch qualified') AS reduced_price_lunch,
    max(student_count) FILTER (
        data_group = 'Free and Reduced-price Lunch Table' AND lunch_program = 'No Category Codes'
    ) AS free_and_reduced_lunch,
    max(student_count) FILTER (data_group = 'Direct Certification') AS direct_certification,
FROM (
    SELECT
        {% for col, alias in mapping.items() %}
        {% if alias == 'student_count' %}
        IF(TRY_CAST("{{ col }}" AS BIGINT) < 0, NULL, TRY_CAST("{{ col }}" AS BIGINT)) AS {{ alias }},
        {% else %}
        "{{ col }}" AS {{ alias }},
        {% endif %}
        {% endfor %}
    FROM {{ source }}
)
GROUP BY ALL

{% else %}

SELECT
    {% for col, alias in mapping.items() %}
    {% if alias in ('free_lunch', 'reduced_price_lunch', 'free_and_reduced_lunch') %}
    IF(TRY_CAST("{{ col }}" AS BIGINT) < 0, NULL, TRY_CAST("{{ col }}" AS BIGINT)) AS {{ alias }},
    {% else %}
    "{{ col }}" AS {{ alias }},
    {% endif %}
    {% endfor %}
FROM {{ source }}

{% endif %}
