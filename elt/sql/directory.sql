SELECT
    {% for col, alias in mapping.items() %}
    {% if alias == 'sch_level' %}
    -- Normalize school level: map numeric codes to text and standardize case
    CASE "{{ col }}"
        -- Numeric codes from pre-2016-2017 data
        WHEN '1' THEN 'Elementary'
        WHEN '2' THEN 'Middle'
        WHEN '3' THEN 'High'
        WHEN '4' THEN 'Other'
        WHEN 'N' THEN 'Not reported'
        -- Case normalization
        WHEN 'Not Reported' THEN 'Not reported'
        WHEN 'Not Applicable' THEN 'Not applicable'
        ELSE "{{ col }}"
    END AS {{ alias }},
    {% elif alias in ('sy_status', 'sy_status_updated', 'sch_type') %}
    TRY_CAST("{{ col }}" AS BIGINT) AS {{ alias }},
    {% elif alias == 'charter' %}
    CASE "{{ col }}"
        WHEN 'Y' THEN 'Yes'
        WHEN '1' THEN 'Yes'
        WHEN 'N' THEN 'No'
        WHEN '2' THEN 'No'
        WHEN 'M' THEN 'Not reported'
        ELSE "{{ col }}"
    END AS {{ alias }},
    {% else %}
    "{{ col }}" AS {{ alias }},
    {% endif %}
    {% endfor %}
FROM
    {{ source }};
